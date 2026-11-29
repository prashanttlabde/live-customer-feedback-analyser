/** Small deterministic PRNG so samples are reproducible from a seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Proportional allocation of `total` slots across groups (largest-remainder),
 * with at least `minPerGroup` per group where the group is large enough.
 */
export function allocate(
  sizes: Record<string, number>,
  total: number,
  minPerGroup: number,
): Record<string, number> {
  const keys = Object.keys(sizes);
  const sum = keys.reduce((s, k) => s + sizes[k], 0);
  const out: Record<string, number> = {};
  let used = 0;
  for (const k of keys) {
    out[k] = Math.min(
      sizes[k],
      Math.max(minPerGroup, Math.floor((sizes[k] / sum) * total)),
    );
    used += out[k];
  }
  const byRemainder = [...keys].sort(
    (a, b) =>
      (sizes[b] / sum) * total - out[b] - ((sizes[a] / sum) * total - out[a]),
  );
  for (let i = 0; used < total && i < byRemainder.length * 4; i += 1) {
    const k = byRemainder[i % byRemainder.length];
    if (out[k] < sizes[k]) {
      out[k] += 1;
      used += 1;
    }
  }
  return out;
}
