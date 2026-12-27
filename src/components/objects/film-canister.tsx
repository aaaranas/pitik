"use client";

import { useId } from "react";

/** A 35mm cassette with its leader out: a roll nobody has shot yet. */
export function FilmCanister({ className }: { className?: string }) {
  const id = useId();
  const url = (name: string) => `url(#${id}${name})`;
  return (
    <svg viewBox="0 0 130 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}can`} x1="0" x2="1">
          <stop offset="0" stopColor="#7d3a53" />
          <stop offset="0.2" stopColor="#f9cbd9" />
          <stop offset="0.36" stopColor="#f0a5bd" />
          <stop offset="0.75" stopColor="#cf7492" />
          <stop offset="1" stopColor="#6f2f47" />
        </linearGradient>
        <linearGradient id={`${id}cap`} x1="0" x2="1">
          <stop offset="0" stopColor="#0d0d0e" />
          <stop offset="0.24" stopColor="#77777d" />
          <stop offset="0.5" stopColor="#2b2b2e" />
          <stop offset="1" stopColor="#060607" />
        </linearGradient>
        <linearGradient id={`${id}film`} x1="0" x2="1" y1="0" y2="0.4">
          <stop offset="0" stopColor="#1b1310" />
          <stop offset="0.35" stopColor="#6d4a38" />
          <stop offset="0.55" stopColor="#3a271f" />
          <stop offset="1" stopColor="#52382b" />
        </linearGradient>
        <radialGradient id={`${id}ground`}>
          <stop offset="0" stopColor="#1d1814" stopOpacity="0.5" />
          <stop offset="1" stopColor="#1d1814" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="62" cy="92" rx="62" ry="7" fill={url("ground")} />
      <path d="M52 21h58c8 0 14 4 14 12v14c0 6-4 9-10 9H98c-6 0-8 3-8 8v16H52z" fill={url("film")} />
      {[62, 73, 84, 95, 106].map((x) => (
        <rect key={x} x={x} y="25" width="5" height="4" rx="1" fill="#fdfbf7" />
      ))}
      {[62, 73].map((x) => (
        <rect key={x} x={x} y="72" width="5" height="4" rx="1" fill="#fdfbf7" />
      ))}
      <rect x="26" y="3" width="13" height="12" rx="2" fill={url("cap")} />
      <rect x="9" y="17" width="47" height="66" fill={url("can")} />
      <rect x="9" y="30" width="47" height="23" fill="#fffaf0" />
      <rect x="9" y="30" width="47" height="23" fill={url("can")} opacity="0.22" />
      <text x="32.5" y="46" textAnchor="middle" className="font-display" fontWeight="800" fontSize="14" letterSpacing="-0.5" fill="#2f2823">
        Pitik
      </text>
      <rect x="50" y="17" width="6" height="66" fill="#000" opacity="0.45" />
      <rect x="5" y="11" width="55" height="9" rx="3" fill={url("cap")} />
      <rect x="5" y="81" width="55" height="9" rx="3" fill={url("cap")} />
    </svg>
  );
}
