/**
 * Generated identicon avatars. No uploads, no third-party image requests:
 * the pattern is derived from the username, so it is stable and private.
 */

function hash(input: string): number {
  let value = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

const INKS = ["#B4481C", "#2C5884", "#2C6A3E", "#7D5200", "#6B4A8A", "#20201E", "#8A3A52", "#2F6F73"];

export function Avatar({
  seed,
  size = 20,
  className = "",
  label,
}: {
  /** Usually the username. Anonymous contributors pass a fixed seed. */
  seed: string;
  size?: number;
  className?: string;
  label?: string;
}) {
  const value = hash(seed || "anonymous");
  const ink = INKS[value % INKS.length]!;
  const cells: { x: number; y: number }[] = [];
  // 5x5 grid, mirrored left to right. 15 bits decide the left three columns.
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      const bit = (value >>> (3 + row * 3 + column)) & 1;
      if (bit) {
        cells.push({ x: column, y: row });
        if (column < 2) cells.push({ x: 4 - column, y: row });
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 7 7"
      className={`shrink-0 rounded-[3px] bg-sunken ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      shapeRendering="crispEdges"
    >
      {cells.map((cell) => (
        <rect key={`${cell.x}-${cell.y}`} x={cell.x + 1} y={cell.y + 1} width={1} height={1} fill={ink} />
      ))}
    </svg>
  );
}
