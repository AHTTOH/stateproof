// HERO — a phone made of ~10k glowing points holds the original document. The pointer pushes points
// away; scrolling scatters the headline letters, brings in the second line and flies the camera in.
import type { ParticlePose } from '../webgl/particles';
import type { Ctx, Driver } from './types';
import { $, $$, lerp, mulberry32, seg, smooth } from './util';

export const hero = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="hero"]');
  const pin = $(el, '.jp-pin');
  const kicker = $(el, '.jp-kicker');
  const hint = $(el, '.jp-hint');
  const title = $$(el, '.jp-hero-title .ch');
  const second = $$(el, '.jp-hero-second .ch');
  const r = mulberry32(3);
  const vec = title.map(() => ({ x: r() * 2 - 1, y: r() * 2 - 1, rot: r() * 140 - 70 }));
  const pose: ParticlePose = { m: 0, alpha: 1, x: 1.9, y: 0, scale: 1, rotX: 0, rotY: 0, camZ: 6, vel: 0 };
  let rotX = 0;
  let rotY = 0;
  let prog = 0;

  const place = () => {
    const m = ctx.mobile();
    pose.x = m ? 0 : 1.9;
    pose.y = m ? -0.95 : 0;
    pose.scale = m ? 0.62 : 1;
  };
  place();

  const mode = ctx.stage.add({
    pin,
    draw: (t, _dt, rect) => {
      if (!ctx.reduce) {
        const tx = ctx.pointer.nx * 0.45 + Math.sin(t * 0.3) * 0.18 + prog * 1.2;
        const ty = -ctx.pointer.ny * 0.22 + prog * 0.35;
        rotY += (tx - rotY) * 0.05;
        rotX += (ty - rotX) * 0.05;
      }
      pose.rotY = rotY;
      pose.rotX = rotX;
      pose.vel = Math.min(1.2, Math.abs(ctx.velocity()) * 0.02);
      ctx.particles.draw(pose, t, rect, ctx.pointer);
    },
  });

  return {
    el,
    visible: (on) => {
      mode.on = on;
    },
    resize: place,
    still: () => {
      place();
      prog = 0;
      pose.camZ = 6;
      pose.alpha = ctx.mobile() ? 0.7 : 1;
    },
    update: (p) => {
      prog = p;
      const m = ctx.mobile();
      const spread = m ? 0.5 : 1;
      const s = smooth(seg(p, 0.12, 0.46));
      title.forEach((c, i) => {
        const v = vec[i];
        c.style.transform = s > 0 ? `translate(${v.x * 260 * spread * s}px, ${v.y * 320 * s}px) rotate(${v.rot * s}deg)` : '';
        c.style.opacity = String(1 - s);
      });
      const inn = seg(p, 0.34, 0.62);
      const out = seg(p, 0.86, 1);
      const n = second.length;
      second.forEach((c, i) => {
        const k = smooth(Math.min(1, Math.max(0, inn * 1.8 - (i / n) * 0.8)));
        c.style.transform = `translateY(${(1 - k) * 110 - out * 60}%)`;
        c.style.opacity = String(k * (1 - out));
      });
      kicker.style.opacity = String(1 - seg(p, 0.04, 0.16));
      hint.style.opacity = String(1 - seg(p, 0.01, 0.06));
      pose.camZ = lerp(6, 3.2, smooth(seg(p, 0.5, 1)));
      pose.alpha = (m ? 0.7 : 1) * (1 - seg(p, 0.8, 1));
    },
  };
};
