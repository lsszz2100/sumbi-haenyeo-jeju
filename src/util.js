// Small math / random helpers shared by every module.

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Frame-rate independent damping factor.
export const damp = (dt, k) => 1 - Math.exp(-dt * k);
export const TAU = Math.PI * 2;

// Seeded PRNG (mulberry32) — same seed, same world.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer lattice hash → [0, 1)
function hash2(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// 2D value noise with smooth interpolation.
export function noise2(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const fx = x - x0, fz = z - z0;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0), b = hash2(x0 + 1, z0);
  const c = hash2(x0, z0 + 1), d = hash2(x0 + 1, z0 + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

// 3-octave fractal noise → ~[0, 1]
export function fbm(x, z) {
  let v = 0, amp = 0.55, f = 1;
  for (let i = 0; i < 3; i++) {
    v += amp * noise2(x * f, z * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return v / 0.9625;
}

export const fmt = (n) => Math.round(n).toLocaleString('en-US');

export function dist2D(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}
