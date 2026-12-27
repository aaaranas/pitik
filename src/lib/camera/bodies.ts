/**
 * What each camera model is made of.
 *
 * Turning the dial should feel like picking up a different camera, not like
 * relabelling the same one — so every model carries its own material, colour
 * and power lamp. Kept as data next to the filters rather than as branches
 * inside the shell, so adding a model stays a one-object change.
 *
 * Keyed by filter id. Anything without an entry gets the default grey body.
 */
export interface CameraBody {
  /** Gradient stops for the shell, lit edge to shaded edge. */
  body: [string, string, string];
  /** `metal` is brushed and throws hard highlights; `plastic` is moulded and grained. */
  finish: "metal" | "plastic";
  /**
   * The power lamp. It sits on the black glass around the screen, not on the
   * body, so lit means bright. Enforced by tests/unit/camera-bodies.test.ts.
   */
  lamp: string;
  /**
   * Colour for text printed on the body.
   *
   * Carried per model because the set holds both pale and black cameras, and
   * one ink cannot serve both.
   */
  ink: string;
  /**
   * Print format this camera produces.
   *
   * `instant` mounts the photograph in a white frame with a deep chin, because
   * that border is what a Polaroid *is* — a grade alone does not make one.
   */
  print?: "instant";
}

/** The black glass every screen is set into. Lamps are checked against it. */
export const PANEL_GLASS = "#101012";

const DARK_INK = "#2A2623";
const LIGHT_INK = "#F4F2EE";

const GREEN = "#5FE08C";
const BLUE = "#6FB6FF";
const AMBER = "#FFB54A";
const RED = "#FF6B5E";

/** The model a new camera opens on, and the one shown before settings load. */
export const DEFAULT_MODEL_ID = "2003";

const DEFAULT_BODY: CameraBody = {
  body: ["#ECE9E4", "#CBC6BE", "#8D877E"],
  finish: "plastic",
  lamp: GREEN,
  ink: DARK_INK,
};

const BODIES: Record<string, CameraBody> = {
  // Champagne metal.
  "2003": { body: ["#F0ECE3", "#D3CBBC", "#918A7C"], finish: "metal", lamp: GREEN, ink: DARK_INK },
  // Cool silver.
  ccd: { body: ["#E9EDF1", "#C2C9D1", "#7D8691"], finish: "metal", lamp: AMBER, ink: DARK_INK },
  // Anodised blue.
  flash: { body: ["#CFDDED", "#97B2D2", "#52708F"], finish: "metal", lamp: BLUE, ink: DARK_INK },
  // Sea-glass plastic.
  "1999": { body: ["#E6EFEA", "#BDD0C8", "#768B82"], finish: "plastic", lamp: GREEN, ink: DARK_INK },
  // Ice-blue slimline.
  "2007": { body: ["#DDEAF1", "#A6C0D0", "#5F7B8D"], finish: "metal", lamp: BLUE, ink: DARK_INK },
  // Rose compact.
  "point-and-shoot": {
    body: ["#F6E1E5", "#DDAEBA", "#986573"],
    finish: "plastic",
    lamp: GREEN,
    ink: DARK_INK,
  },
  // Graphite camcorder with a red record lamp.
  camcorder: { body: ["#5B5D65", "#3D3F46", "#1E1F23"], finish: "metal", lamp: RED, ink: LIGHT_INK },
  // Lilac silver.
  "mini-dv": { body: ["#EDE6F0", "#CABCD0", "#84758A"], finish: "metal", lamp: RED, ink: DARK_INK },
  // Black polycarbonate, grained for grip.
  superzoom: { body: ["#49494D", "#2D2D31", "#151517"], finish: "plastic", lamp: AMBER, ink: LIGHT_INK },
  // Office-beige plastic with a green cast.
  webcam: { body: ["#EFF1EA", "#CFD5C6", "#8C9482"], finish: "plastic", lamp: GREEN, ink: DARK_INK },
  // Copper metal.
  "pocket-cam": { body: ["#F6DECF", "#DDAE90", "#986A4E"], finish: "metal", lamp: BLUE, ink: DARK_INK },
  // Instant film: still the white body everyone pictures.
  polaroid: {
    body: ["#FFFFFF", "#EFEBE4", "#AFA79B"],
    finish: "plastic",
    lamp: AMBER,
    ink: DARK_INK,
    print: "instant",
  },
};

export function getCameraBody(filterId: string): CameraBody {
  return BODIES[filterId] ?? DEFAULT_BODY;
}

/** Whether a body is one of the black ones, so its trim can invert. */
export function isDarkBody(body: CameraBody): boolean {
  return body.ink === LIGHT_INK;
}
