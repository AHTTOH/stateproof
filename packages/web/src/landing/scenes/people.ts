// THREE PEOPLE — a pinned horizontal gallery. Scroll moves the track sideways, scroll speed skews it and
// drives the marquee, and each card tilts toward the pointer with a moving glare.
import type { Ctx, Driver } from './types';
import { $, $$, clamp, seg, smooth } from './util';

export const people = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="people"]');
  const track = $(el, '.jp-track');
  const cards = $$(el, '.jp-card');
  const marquee = $(el, '.jp-marquee-inner');
  let travel = 0;
  let skew = 0;
  let mx = 0;
  const measure = () => {
    travel = Math.max(0, track.scrollWidth - innerWidth);
  };
  measure();

  const cleanups: (() => void)[] = [];
  if (!ctx.reduce && ctx.finePointer) {
    for (const card of cards) {
      const move = (e: PointerEvent) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width;
        const y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ry', `${(x - 0.5) * 16}deg`);
        card.style.setProperty('--rx', `${(0.5 - y) * 12}deg`);
        card.style.setProperty('--gx', `${x * 100}%`);
        card.style.setProperty('--gy', `${y * 100}%`);
        card.style.setProperty('--glare', '1');
      };
      const leave = () => {
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--glare', '0');
      };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerleave', leave);
      cleanups.push(() => {
        card.removeEventListener('pointermove', move);
        card.removeEventListener('pointerleave', leave);
      });
    }
  }

  return {
    el,
    resize: measure,
    visible: (on) => {
      if (on) measure();
    },
    dispose: () => cleanups.forEach((f) => f()),
    update: (p, _t, dt) => {
      const v = ctx.velocity();
      const x = -smooth(seg(p, 0.05, 0.95)) * travel;
      skew += (clamp(v * -0.12, -7, 7) - skew) * 0.12;
      track.style.transform = `translate3d(${x}px, 0, 0) skewX(${skew}deg)`;
      const W = innerWidth;
      for (const card of cards) {
        const r = card.getBoundingClientRect();
        const d = clamp((r.left + r.width / 2 - W / 2) / W, -1, 1);
        card.style.setProperty('--sc', String(1 - Math.abs(d) * 0.08));
      }
      const half = marquee.scrollWidth / 2;
      mx -= (60 + Math.min(Math.abs(v), 120) * 14) * dt * (v < -0.5 ? -1 : 1);
      if (half > 0) mx = ((mx % half) - half) % half;
      marquee.style.transform = `translate3d(${mx}px, 0, 0)`;
    },
  };
};
