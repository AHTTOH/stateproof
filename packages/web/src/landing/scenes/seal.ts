// THE SEAL — the document dissolves into points and morphs, in stages, into a single glowing seal.
// The big word decodes from "원본" to "증명" glyph by glyph as the morph runs.
import type { ParticlePose } from '../webgl/particles';
import { PAGE } from '../webgl/particles';
import type { Ctx, Driver } from './types';
import { $, $$, SCRAMBLE_GLYPHS, SCRAMBLE_GLYPHS_LATIN, clamp01, lerp, mulberry32, seg, smooth } from './util';

const VIEW_H = 2 * 6 * Math.tan((25 * Math.PI) / 180); // visible world height at z = 6, fov 50
const SEAL_DIAMETER = 4.1;

export const seal = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="seal"]');
  const pin = $(el, '.jp-pin');
  const ghost = $(el, '.jp-ghost');
  const caps = $$(el, '.jp-seal-caps li');
  const scr = $(el, '.jp-scr');
  const label = $(el, '.jp-scr-label');
  const from = scr.textContent ?? '';
  const to = (label.textContent ?? '').split('→')[1]?.trim() ?? '';
  // Latin copy scrambles with glyphs of similar width so the word does not jump around.
  const glyphs = /[a-z]/i.test(from) ? SCRAMBLE_GLYPHS_LATIN : SCRAMBLE_GLYPHS;
  const L = Math.max([...from].length, [...to].length);
  const fromCh = [...from];
  const toCh = [...to];
  const r = mulberry32(17);
  const starts = Array.from({ length: L }, (_, i) => (i / L) * 0.45 + r() * 0.12);
  const pose: ParticlePose = { m: 1, alpha: 0, x: 0, y: 0, scale: 1, rotX: 0, rotY: 0, camZ: 6, vel: 0 };
  let docScale = 1;
  let sealScale = 1;
  let last = '';

  const measure = () => {
    const rect = pin.getBoundingClientRect();
    const g = ghost.getBoundingClientRect();
    const h = rect.height || innerHeight;
    docScale = ((g.height / h) * VIEW_H) / PAGE.h;
    const viewW = VIEW_H * ((rect.width || innerWidth) / h);
    sealScale = Math.min(1, (viewW * 0.84) / SEAL_DIAMETER, (VIEW_H * 0.66) / SEAL_DIAMETER);
  };
  measure();

  const scramble = (q: number, t: number) => {
    let out = '';
    for (let i = 0; i < L; i++) {
      const a = starts[i];
      const b = a + 0.4;
      if (q >= b) out += toCh[i] ?? '';
      else if (q >= a) out += glyphs[Math.floor((Math.sin(t * 40 + i * 13.1) * 0.5 + 0.5) * glyphs.length) % glyphs.length];
      else out += fromCh[i] ?? '';
    }
    if (out !== last) {
      scr.textContent = out;
      last = out;
    }
    scr.classList.toggle('is-done', q >= 1);
  };

  const mode = ctx.stage.add({
    pin,
    draw: (t, _dt, rect) => {
      pose.vel = Math.min(1, Math.abs(ctx.velocity()) * 0.015);
      ctx.particles.draw(pose, t, rect, ctx.pointer);
    },
  });

  return {
    el,
    visible: (on) => {
      mode.on = on;
      if (on) measure();
    },
    resize: measure,
    still: () => {
      measure();
      pose.m = 4;
      pose.alpha = 1;
      pose.scale = sealScale;
      pose.rotX = 0;
      pose.rotY = 0;
      pose.y = ctx.mobile() ? 0.35 : 0.1;
      pose.x = ctx.mobile() ? 0 : 1.5;
      scr.textContent = to;
      scr.classList.add('is-done');
    },
    update: (p, t) => {
      const dissolve = seg(p, 0.02, 0.12);
      ghost.style.opacity = String(1 - dissolve);
      ghost.style.filter = dissolve > 0 ? `blur(${dissolve * 10}px)` : '';
      ghost.style.transform = `translate(-50%, -50%) scale(${1 + dissolve * 0.08})`;
      pose.alpha = smooth(seg(p, 0, 0.1));

      const k = seg(p, 0.12, 0.8) * 3;
      const i = Math.min(2, Math.floor(k));
      const f = smooth(seg(k - i, 0.2, 0.8));
      pose.m = 1 + i + f;
      const settle = smooth(seg(p, 0.72, 0.86));
      const spin = k * 2.1;
      pose.rotY = spin * (1 - settle) + ctx.pointer.nx * 0.25;
      pose.rotX = clamp01(1 - Math.abs(pose.m - 2)) * 0.95 + Math.sin(k * 2) * 0.25 * (1 - settle) - ctx.pointer.ny * 0.15;
      pose.scale = lerp(docScale, sealScale, smooth(seg(pose.m, 1, 4)));
      pose.y = lerp(0, ctx.mobile() ? 0.35 : 0.1, settle);
      pose.x = lerp(0, ctx.mobile() ? 0 : 1.5, settle);

      caps.forEach((c, j) => {
        const o = clamp01(1 - Math.abs(pose.m - (j + 1)) * 2.4) * (j === 0 ? 1 - dissolve * 0.2 : 1);
        c.style.opacity = String(o);
        c.style.transform = `translateY(${(pose.m - (j + 1)) * -40}px)`;
      });
      scramble(seg(p, 0.14, 0.8), t);
    },
  };
};
