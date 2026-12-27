"use client";

import { useId } from "react";

const SKIES = ["#a8c9f0", "#f5b8cb", "#f7e3a1"];

/** Two strips straight out of the slot, one curling over the other. */
export function BoothPrint({ className }: { className?: string }) {
  const id = useId();
  const url = (name: string) => `url(#${id}${name})`;
  const strip = (offset: number) => (
    <>
      <rect width="34" height="92" fill={url("paper")} />
      {[0, 1, 2].map((row) => {
        const y = 4 + row * 26;
        return (
          <g key={row} transform={`translate(4 ${y})`}>
            <rect width="26" height="23" fill={SKIES[(row + offset) % 3]} />
            {/* Two people, close together, a little out of place each time. */}
            <g fill="#3a2d28">
              <circle cx={9 + row} cy={11 - (row % 2)} r="4.2" />
              <path d={`M${2 + row} 23c0-6 3-8 7-8s7 2 7 8z`} />
            </g>
            <g fill="#74503f">
              <circle cx={18 - row} cy={12 + (row % 2)} r="4" />
              <path d={`M${11 - row} 23c0-5 3-7 7-7s7 2 7 7z`} />
            </g>
            <rect width="26" height="23" fill={url("gloss")} />
          </g>
        );
      })}
    </>
  );
  return (
    <svg viewBox="0 -1 100 112" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}paper`} x1="0" x2="1" y1="0" y2="0.3">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#f6f2ea" />
          <stop offset="1" stopColor="#ddd5c8" />
        </linearGradient>
        <linearGradient id={`${id}gloss`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0.04" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
        <filter id={`${id}cast`} x="-0.4" y="-0.2" width="1.8" height="1.5">
          <feDropShadow dx="1" dy="3" stdDeviation="2.4" floodColor="#2f2823" floodOpacity="0.45" />
        </filter>
      </defs>
      <g transform="translate(12 9) rotate(-9 17 46)" filter={url("cast")}>
        {strip(1)}
      </g>
      <g transform="translate(48 4) rotate(7 17 46)" filter={url("cast")}>
        {strip(0)}
      </g>
    </svg>
  );
}
