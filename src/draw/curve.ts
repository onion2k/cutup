/** The curve of `Grade.glsl`, for it to be drawn where it is set: the same sums, which a test in `smoke/` holds to those. */
export type Curve = readonly number[];

const slope = (a: number, b: number) => (a * b > 0 ? (2 * a * b) / (a + b) : 0);

/** How light something becomes, from 0 to 1 and a little beyond. `curve` is how far black, dark, light and white are moved. */
export function curveAt(curve: Curve, x: number): number {
  const y = curve.map((off, i) => off + i / 3);
  const rise = [y[1]! - y[0]!, y[2]! - y[1]!, y[3]! - y[2]!] as const;
  const m = [rise[0], slope(rise[0], rise[1]), slope(rise[1], rise[2]), rise[2]];
  const part = Math.max(0, Math.min(1, x)) * 3;
  const i = Math.floor(Math.min(part, 2));
  const [t, s] = [part - i, 1 - part + i];
  return y[i]! * (1 + 2 * t) * s * s + m[i]! * t * s * s + y[i + 1]! * t * t * (3 - 2 * t) - m[i + 1]! * t * t * s;
}
