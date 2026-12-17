// The computer's own source of chance (mulberry32), apart from the engine's
// seed: thinking never changes a battle's dice or draws.

export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleInPlace<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** A random pick weighted by softmax(score / temperature). */
export function softmaxPick<T>(items: T[], score: (t: T) => number, temperature: number, rng: Rng): T {
  if (items.length === 1 || temperature <= 0) return items.reduce((a, b) => (score(b) > score(a) ? b : a));
  const top = Math.max(...items.map(score));
  const w = items.map((t) => Math.exp((score(t) - top) / temperature));
  let x = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) {
    x -= w[i];
    if (x <= 0) return items[i];
  }
  return items[items.length - 1];
}
