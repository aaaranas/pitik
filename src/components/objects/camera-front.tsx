"use client";

import { useId } from "react";
import { getCameraBody, isDarkBody } from "@/lib/camera/bodies";

/**
 * The camera from the front, lit like a product photograph.
 *
 * It takes its material and colour from the same record the viewfinder uses,
 * so the one standing on the home screen is the one you last had in your hand.
 * Static vector paint: no image to download, and nothing that animates.
 */
export function CameraFront({ modelId, className }: { modelId: string; className?: string }) {
  const id = useId();
  const ref = (name: string) => `${id}${name}`;
  const url = (name: string) => `url(#${id}${name})`;
  const body = getCameraBody(modelId);
  const dark = isDarkBody(body);
  const [lit, mid, low] = body.body;
  const shine = dark ? 0.22 : 0.75;

  return (
    <svg viewBox="0 0 400 270" className={className} aria-hidden>
      <defs>
        <linearGradient id={ref("body")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={lit} />
          <stop offset="0.12" stopColor={lit} />
          <stop offset="0.5" stopColor={mid} />
          <stop offset="0.86" stopColor={mid} />
          <stop offset="1" stopColor={low} />
        </linearGradient>
        <linearGradient id={ref("sweep")} x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0" stopColor="#000" stopOpacity="0.28" />
          <stop offset="0.07" stopColor="#fff" stopOpacity={shine * 0.6} />
          <stop offset="0.24" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.72" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.86" stopColor="#fff" stopOpacity={shine * 0.55} />
          <stop offset="0.95" stopColor="#000" stopOpacity="0.05" />
          <stop offset="1" stopColor="#000" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={ref("chrome")} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.22" stopColor="#c4c6cb" />
          <stop offset="0.45" stopColor="#6d7077" />
          <stop offset="0.6" stopColor="#eceded" />
          <stop offset="0.8" stopColor="#8b8e95" />
          <stop offset="1" stopColor="#4b4d53" />
        </linearGradient>
        <linearGradient id={ref("chromeback")} x1="0.85" y1="1" x2="0.15" y2="0">
          <stop offset="0" stopColor="#f4f4f5" />
          <stop offset="0.4" stopColor="#85888f" />
          <stop offset="1" stopColor="#3d3f44" />
        </linearGradient>
        <linearGradient id={ref("knob")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#55575d" />
          <stop offset="0.25" stopColor="#f7f7f8" />
          <stop offset="0.55" stopColor="#a5a7ad" />
          <stop offset="1" stopColor="#46484d" />
        </linearGradient>
        <linearGradient id={ref("rubber")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#121213" />
          <stop offset="0.35" stopColor="#4a4a4e" />
          <stop offset="1" stopColor="#1f1f21" />
        </linearGradient>
        <radialGradient id={ref("barrel")} cx="0.38" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#4c4c50" />
          <stop offset="0.6" stopColor="#1c1c1e" />
          <stop offset="1" stopColor="#0a0a0b" />
        </radialGradient>
        <radialGradient id={ref("glass")} cx="0.5" cy="0.55" r="0.55">
          <stop offset="0" stopColor="#05060a" />
          <stop offset="0.34" stopColor="#0c1026" />
          <stop offset="0.62" stopColor="#2b2a68" />
          <stop offset="0.82" stopColor="#4c3f86" />
          <stop offset="1" stopColor="#0b0b14" />
        </radialGradient>
        <linearGradient id={ref("flare")} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#a9c8ff" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id={ref("flash")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8f949c" />
          <stop offset="0.4" stopColor="#f5f7fa" />
          <stop offset="1" stopColor="#b9bec6" />
        </linearGradient>
        <radialGradient id={ref("ground")}>
          <stop offset="0" stopColor="#1d1814" stopOpacity="0.6" />
          <stop offset="0.6" stopColor="#1d1814" stopOpacity="0.22" />
          <stop offset="1" stopColor="#1d1814" stopOpacity="0" />
        </radialGradient>
        <pattern id={ref("ribs")} width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="1.4" height="4" fill="#5d636c" opacity="0.45" />
          <rect x="1.4" width="1" height="4" fill="#fff" opacity="0.7" />
        </pattern>
        <pattern id={ref("dimples")} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="3.5" cy="3.5" r="1.7" fill="#000" opacity="0.55" />
          <circle cx="3.5" cy="4.2" r="1.5" fill="#fff" opacity="0.1" />
        </pattern>
        <pattern id={ref("knurl")} width="3" height="10" patternUnits="userSpaceOnUse">
          <rect width="1.3" height="10" fill="#000" opacity="0.5" />
        </pattern>
        <filter id={ref("grain")} x="0" y="0" width="1" height="1">
          <feTurbulence
            type="fractalNoise"
            baseFrequency={body.finish === "metal" ? "0.012 1.1" : "0.9"}
            numOctaves="2"
            seed="4"
          />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.55 0 0 0 -0.2" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter id={ref("soft")} x="-0.3" y="-0.3" width="1.6" height="1.6">
          <feGaussianBlur stdDeviation="5" />
        </filter>
        <path id={ref("legend")} d="M242 85a62 62 0 1 1-.01 0" />
        <clipPath id={ref("bodyclip")}>
          <rect x="22" y="48" width="356" height="192" rx="27" />
        </clipPath>
      </defs>

      <ellipse cx="200" cy="243" rx="196" ry="17" fill={url("ground")} />

      {/* Top plate: release, mode wheel, and the strap lug behind them. */}
      <rect x="60" y="29" width="54" height="24" rx="5" fill={url("knob")} />
      <rect x="66" y="22" width="42" height="13" rx="5" fill={url("chrome")} stroke="#2b2c30" strokeWidth="1" />
      <rect x="132" y="35" width="46" height="18" rx="3" fill={url("knob")} />
      <rect x="132" y="35" width="46" height="18" rx="3" fill={url("knurl")} />

      {/* Body. */}
      <rect x="22" y="48" width="356" height="192" rx="27" fill={url("body")} />
      <rect x="22" y="48" width="356" height="192" rx="27" fill="#000" filter={url("grain")} opacity={dark ? 0.5 : 0.32} />
      <rect x="22" y="48" width="356" height="192" rx="27" fill={url("sweep")} />
      <path d="M40 50.5h320" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity={dark ? 0.3 : 0.9} />
      <g clipPath={url("bodyclip")}>
        <path d="M22 78h356" stroke="#000" strokeWidth="1.2" opacity="0.4" />
        <path d="M22 79.4h356" stroke="#fff" strokeWidth="1.2" opacity={dark ? 0.12 : 0.55} />
        {/* Grip. */}
        <path d="M22 80h62c10 0 14 8 14 20v96c0 24-6 44-14 44H22z" fill={url("rubber")} />
        <path d="M22 80h62c10 0 14 8 14 20v96c0 24-6 44-14 44H22z" fill={url("dimples")} />
        <path d="M84 80c10 0 14 8 14 20v96c0 24-6 44-14 44" fill="none" stroke="#000" strokeWidth="2" opacity="0.6" />
        <path d="M86 80c10 0 14 8 14 20v96c0 24-6 44-14 44" fill="none" stroke="#fff" strokeWidth="1.2" opacity={dark ? 0.12 : 0.6} />
      </g>
      <rect x="22.75" y="48.75" width="354.5" height="190.5" rx="26.5" fill="none" stroke="#000" strokeWidth="1.5" opacity="0.35" />

      {/* Flash, optical finder, focus lamp. */}
      <rect x="314" y="88" width="50" height="28" rx="5" fill="#0d0d0f" />
      <rect x="317" y="91" width="44" height="22" rx="3" fill={url("flash")} />
      <rect x="317" y="91" width="44" height="22" rx="3" fill={url("ribs")} />
      <path d="M319 93h22l-12 18h-10z" fill="#fff" opacity="0.4" />
      <rect x="109" y="89" width="30" height="21" rx="4" fill="#0d0d0f" />
      <rect x="112" y="92" width="24" height="15" rx="2" fill={url("glass")} />
      <path d="M113 93h10l-7 13h-3z" fill="#fff" opacity="0.4" />
      <circle cx="339" cy="132" r="5.5" fill="#0d0d0f" />
      <circle cx="339" cy="132" r="3.6" fill={body.lamp} />
      <circle cx="337.8" cy="130.8" r="1.2" fill="#fff" />

      {/* Badge, raised: a light edge above, a dark one below. */}
      <g className="font-display" fontWeight="800" fontSize="25" letterSpacing="-1.1">
        <text x="314" y="219" fill="#fff" opacity={dark ? 0.2 : 0.8}>Pitik</text>
        <text x="313" y="218" fill={dark ? "#cfd0d4" : "#2a2623"}>Pitik</text>
      </g>

      {/* Lens, outside in. */}
      <ellipse cx="236" cy="164" rx="88" ry="84" fill="#000" opacity="0.42" filter={url("soft")} />
      <circle cx="242" cy="147" r="87" fill={url("chrome")} />
      <circle cx="242" cy="147" r="87" fill="none" stroke="#17181a" strokeWidth="1.2" opacity="0.7" />
      <circle cx="242" cy="147" r="81" fill={url("chromeback")} />
      <circle cx="242" cy="147" r="77" fill={url("barrel")} />
      <circle cx="242" cy="147" r="73.5" fill="none" stroke="#000" strokeWidth="6" />
      <circle cx="242" cy="147" r="73.5" fill="none" stroke="#5a5a60" strokeWidth="6" strokeDasharray="1.4 2.4" opacity="0.75" />
      <circle cx="242" cy="147" r="69" fill={url("barrel")} stroke="#000" strokeWidth="1" />
      <text className="font-mono" fontSize="8.5" letterSpacing="1.55" fill="#d9d6d0">
        <textPath href={`#${ref("legend")}`}>
          PITIK LENS ● MADE FOR MOMENTS TOGETHER ● KEEP IT CLOSE ●
        </textPath>
      </text>
      <circle cx="242" cy="147" r="54" fill={url("chromeback")} />
      <circle cx="242" cy="147" r="52" fill="#0a0a0b" />
      <circle cx="242" cy="147" r="46" fill={url("barrel")} stroke="#000" strokeWidth="2" />
      <circle cx="242" cy="147" r="38" fill={url("chromeback")} opacity="0.75" />
      <circle cx="242" cy="147" r="36.5" fill={url("glass")} />
      {/* Coatings and the window it is standing opposite. */}
      <path d="M213 163a33 33 0 0 0 55 6 40 40 0 0 1-55-6z" fill="#58d6b4" opacity="0.38" />
      <path d="M271 132a33 33 0 0 1-6 40 44 44 0 0 0 6-40z" fill="#e58ac2" opacity="0.32" />
      <circle cx="242" cy="149" r="12" fill="#020203" />
      <circle cx="242" cy="149" r="12" fill="none" stroke="#6b66b8" strokeWidth="1" opacity="0.6" />
      <path d="M218 141c1-13 9-22 21-25l2 12c-8 2-12 7-13 15z" fill={url("flare")} />
      <path d="M229 114.5l1.8 28" stroke="#0c1026" strokeWidth="1.6" opacity="0.7" />
      <circle cx="257" cy="164" r="4" fill="#bcd4ff" opacity="0.5" />
      <circle cx="262" cy="170" r="1.8" fill="#fff" opacity="0.7" />
    </svg>
  );
}
