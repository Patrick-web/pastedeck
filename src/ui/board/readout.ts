/** Circuit board detail 28: numbers as readouts: zero-padded, tabular, in the label face. */

export function pad(n: number, width = 2): string {
  return String(Math.max(0, Math.round(n))).padStart(width, "0");
}

/** "03:42" from seconds. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** "012/200": used padded to the width of the limit. */
export function ofMax(used: number, max: number, unit = ""): string {
  const w = String(Math.round(max)).length;
  return `${pad(used, w)}/${Math.round(max)}${unit ? ` ${unit}` : ""}`;
}
