export type Interval = { share: number; low: number; high: number };

/** Wilson score interval for a binomial share (95% by default). */
export function wilsonInterval(
  k: number,
  n: number,
  z = 1.96,
): Interval | null {
  if (n <= 0 || k < 0 || k > n) return null;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return {
    share: p,
    low: Math.max(0, centre - half),
    high: Math.min(1, centre + half),
  };
}
