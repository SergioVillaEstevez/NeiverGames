import { Vector3 } from 'three';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent approach to a target. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
/** Goes from 0 to 1 and overshoots like a heavy object that was thrown. */
export const spring = (t: number, decay: number, freq: number) =>
  t <= 0 ? 0 : 1 - Math.exp(-decay * t) * Math.cos(freq * t);

export function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Key = [time: number, ...values: number[]];

/** Smooth interpolation through timed keys (Hermite with finite-difference tangents). */
export function track(keys: Key[], t: number, out: number[]): number[] {
  const last = keys.length - 1;
  const n = keys[0].length - 1;
  if (t <= keys[0][0] || t >= keys[last][0]) {
    const k = t <= keys[0][0] ? keys[0] : keys[last];
    for (let i = 0; i < n; i++) out[i] = k[i + 1];
    return out;
  }
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)];
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k3 = keys[Math.min(last, i + 2)];
  const d = k2[0] - k1[0];
  const u = (t - k1[0]) / d;
  const u2 = u * u;
  const u3 = u2 * u;
  for (let c = 1; c <= n; c++) {
    const m1 = i === 0 ? (k2[c] - k1[c]) / d : (k2[c] - k0[c]) / (k2[0] - k0[0]);
    const m2 = i + 1 === last ? 0 : (k3[c] - k1[c]) / (k3[0] - k1[0]);
    out[c - 1] =
      (2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * d * m1 + (3 * u2 - 2 * u3) * k2[c] + (u3 - u2) * d * m2;
  }
  return out;
}

export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
