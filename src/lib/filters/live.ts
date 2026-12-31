import { centreCrop, renderCapture } from "./canvas";
import { buildChannelLuts, hexToRgb } from "./math";
import type { Adjustments } from "./types";

/**
 * The look, on moving pictures.
 *
 * `renderCapture` takes the better part of a second and a clip needs thirty a
 * second, so this does the same colour work on the graphics chip: the same lookup
 * tables, then split toning, saturation and the vignette, in the order the
 * photograph gets them. Grain, sharpening and bloom are left out. The still is what
 * they are for, and leaving them out understates the look, which is the safe way to
 * be wrong.
 */
export interface LiveGrader {
  /** One graded frame, cropped to `aspect`. Good until the next call. */
  grade: (
    source: HTMLVideoElement | CanvasImageSource,
    aspect: number,
  ) => CanvasImageSource;
  dispose: () => void;
}

/** Longest edge of a graded frame. It lands in a well a few hundred pixels wide. */
const MAX_EDGE = 720;
/** And of one done without a graphics chip, where every pixel is paid for by hand. */
const MAX_EDGE_SLOW = 320;

const VERTEX = `
attribute vec2 corner;
uniform vec4 crop;
varying vec2 at;
varying vec2 place;
void main() {
  place = corner;
  at = crop.xy + vec2(corner.x, 1.0 - corner.y) * crop.zw;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `
precision highp float;
varying vec2 at;
varying vec2 place;
uniform sampler2D frame;
uniform sampler2D tones;
uniform vec4 shadowCast;
uniform vec4 highlightCast;
uniform float saturation;
uniform float vignette;
uniform vec2 size;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
float index(float v) { return (floor(v * 255.0 + 0.5) + 0.5) / 256.0; }
void main() {
  vec3 raw = texture2D(frame, at).rgb;
  vec3 c = vec3(
    texture2D(tones, vec2(index(raw.r), 0.5)).r,
    texture2D(tones, vec2(index(raw.g), 0.5)).g,
    texture2D(tones, vec2(index(raw.b), 0.5)).b
  );
  float l = clamp(dot(c, LUMA), 0.0, 1.0);
  c += (shadowCast.rgb - c) * (1.0 - l) * (1.0 - l) * shadowCast.a * 0.5;
  c += (highlightCast.rgb - c) * l * l * highlightCast.a * 0.5;
  float grey = dot(c, LUMA);
  c = clamp(grey + (c - grey) * saturation, 0.0, 1.0);
  float reach = length(size) / 2.0;
  float inner = reach * (1.0 - vignette * 0.55);
  float away = length((place - 0.5) * size);
  float dark = clamp((away - inner) / max(reach - inner, 0.001), 0.0, 1.0);
  gl_FragColor = vec4(c * (1.0 - dark * vignette * 0.75), 1.0);
}`;

function sizeOf(source: CanvasImageSource): { width: number; height: number } {
  if ("videoWidth" in source)
    return { width: source.videoWidth, height: source.videoHeight };
  return {
    width: Number((source as ImageBitmap).width),
    height: Number((source as ImageBitmap).height),
  };
}

function createFastGrader(adj: Adjustments): LiveGrader | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
  });
  if (!gl) return null;
  const dispose = () => gl.getExtension("WEBGL_lose_context")?.loseContext();

  const program = gl.createProgram();
  for (const [type, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const corner = gl.getAttribLocation(program, "corner");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const texture = (unit: number, name: string, filter: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  };
  const uniform = (name: string) => gl.getUniformLocation(program, name);

  texture(1, "tones", gl.NEAREST);
  const luts = buildChannelLuts(adj);
  const tones = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++)
    tones.set([luts[0][i], luts[1][i], luts[2][i], 255], i * 4);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    256,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    tones,
  );

  for (const [name, cast] of [
    ["shadowCast", adj.splitShadow],
    ["highlightCast", adj.splitHighlight],
  ] as const) {
    const [r, g, b] = cast ? hexToRgb(cast.color) : [0, 0, 0];
    gl.uniform4f(uniform(name), r / 255, g / 255, b / 255, cast?.amount ?? 0);
  }
  gl.uniform1f(uniform("saturation"), adj.saturation);
  gl.uniform1f(uniform("vignette"), adj.vignette);
  const cropAt = uniform("crop");
  const sizeAt = uniform("size");
  texture(0, "frame", gl.LINEAR);

  return {
    grade(source, aspect) {
      const { width, height } = sizeOf(source);
      if (!width || !height || gl.isContextLost()) return source;
      const crop = centreCrop(width, height, aspect);
      const scale = Math.min(1, MAX_EDGE / Math.max(crop.sw, crop.sh));
      const w = Math.round(crop.sw * scale);
      const h = Math.round(crop.sh * scale);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
        gl.uniform2f(sizeAt, w, h);
      }
      gl.uniform4f(
        cropAt,
        crop.sx / width,
        crop.sy / height,
        crop.sw / width,
        crop.sh / height,
      );
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        source as TexImageSource,
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return canvas;
    },
    dispose,
  };
}

/** The same look from the photograph's own code, small enough to keep up. */
function createSlowGrader(adj: Adjustments): LiveGrader {
  const adjustments = { ...adj, grain: 0, sharpness: 0, bloom: 0 };
  return {
    grade: (source, aspect) => {
      const { width, height } = sizeOf(source);
      if (!width || !height) return source;
      return renderCapture(source, {
        adjustments,
        aspect,
        maxDimension: MAX_EDGE_SLOW,
      }) as CanvasImageSource;
    },
    dispose: () => undefined,
  };
}

export function createLiveGrader(adj: Adjustments): LiveGrader {
  return createFastGrader(adj) ?? createSlowGrader(adj);
}
