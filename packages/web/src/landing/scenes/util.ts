// Small math helpers shared by every scene driver.
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const clamp01 = (v: number): number => clamp(v, 0, 1);
/** Where p sits inside [a, b], clamped to 0..1. Scenes cut their progress into segments with it. */
export const seg = (p: number, a: number, b: number): number => clamp01((p - a) / (b - a));
export const smooth = (x: number): number => x * x * (3 - 2 * x);
export const easeOut = (x: number): number => 1 - Math.pow(1 - x, 3);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Seeded PRNG so procedural layouts come out the same on every load. */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (el === null) throw new Error(`landing: missing element ${sel}`);
  return el;
};
export const $$ = <T extends Element = HTMLElement>(root: ParentNode, sel: string): T[] => [...root.querySelectorAll<T>(sel)];

export const SCRAMBLE_GLYPHS_LATIN = '!<>-_/[]{}=+*^?#01ABCDEFGHKXZ';
export const SCRAMBLE_GLYPHS ='!<>-_\\/[]{}=+*^?#01アイウエオカキクケコ증명봉인';
