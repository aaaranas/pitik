/**
 * Seven-segment numerals, drawn rather than set.
 *
 * On a reflective LCD the segments that are off are still faintly there, which
 * is most of what makes one look like glass and not like a font. Every
 * character drawn here is a real value; the ghosts are only its unlit half.
 */
const SEGMENTS = {
  a: "2.4,1 9.6,1 8,2.9 4,2.9",
  b: "10.6,1.8 10.6,9.5 9.5,9.5 8.7,8.6 8.7,3.7",
  c: "10.6,10.5 10.6,18.2 8.7,16.3 8.7,11.4 9.5,10.5",
  d: "2.4,19 9.6,19 8,17.1 4,17.1",
  e: "1.4,10.5 1.4,18.2 3.3,16.3 3.3,11.4 2.5,10.5",
  f: "1.4,1.8 1.4,9.5 2.5,9.5 3.3,8.6 3.3,3.7",
  g: "3,10 4,9.05 8,9.05 9,10 8,10.95 4,10.95",
} as const;

const DIGITS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
  "-": "g",
};

export function SevenSegment({ value, className }: { value: string; className?: string }) {
  // A colon takes less room than a digit, so positions are accumulated.
  const cells: { char: string; x: number }[] = [];
  let width = 0;
  for (const char of value) {
    cells.push({ char, x: width });
    width += char === ":" ? 5 : 12.5;
  }

  return (
    <svg
      viewBox={`-1 0 ${width + 2} 20`}
      className={className}
      style={{ aspectRatio: (width + 2) / 20 }}
      fill="currentColor"
      aria-hidden
    >
      <g transform="skewX(-5) translate(1 0)">
        {cells.map(({ char, x }, index) =>
          char === ":" ? (
            <g key={index} transform={`translate(${x} 0)`}>
              <rect x="1.5" y="5.4" width="2" height="2.2" />
              <rect x="1.5" y="12.4" width="2" height="2.2" />
            </g>
          ) : (
            <g key={index} transform={`translate(${x} 0)`}>
              {/* The liquid sits above the reflector, so a lit segment shades it. */}
              <g transform="translate(0.7 0.9)" opacity="0.2">
                {Object.entries(SEGMENTS).map(([name, points]) =>
                  DIGITS[char]?.includes(name) ? <polygon key={name} points={points} /> : null,
                )}
              </g>
              {Object.entries(SEGMENTS).map(([name, points]) => (
                <polygon
                  key={name}
                  points={points}
                  opacity={DIGITS[char]?.includes(name) ? 1 : 0.07}
                />
              ))}
            </g>
          ),
        )}
      </g>
    </svg>
  );
}
