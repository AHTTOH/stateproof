// CTA — raymarched chrome metaballs scatter and fuse into one body as the closing line rises; the pointer
// moves a lime highlight across the chrome. Reduced motion shows a still CSS orb instead of the shader.
import * as THREE from 'three';
import { createRaymarch, type RaymarchPose } from '../webgl/raymarch';
import type { Ctx, Driver } from './types';
import { $, $$, easeOut, lerp, seg, smooth } from './util';

export const cta = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="cta"]');
  const pin = $(el, '.jp-pin');
  const chars = $$(el, '.jp-cta-title .ch');
  const actions = $(el, '.jp-cta-actions');
  const foot = $(el, '.jp-foot');
  const ray = ctx.reduce ? null : createRaymarch(ctx.stage.renderer, ctx.mobile);
  const pose: RaymarchPose = { spread: 1.9, blend: 0.26, orbit: 0, height: 0.6, dist: 6, light: new THREE.Vector3(2, 2, 4) };
  let prog = 0;

  const mode = ray
    ? ctx.stage.add({
        pin,
        resize: (w, h) => ray.resize(w, h),
        draw: (t, _dt, rect) => {
          const idle = performance.now() - ctx.pointer.moved > 2500;
          const nx = idle ? Math.sin(t * 0.5) : ctx.pointer.nx;
          const ny = idle ? Math.cos(t * 0.37) * 0.5 : ctx.pointer.ny;
          pose.light.set(nx * 4, ny * 3 + 0.5, 4);
          const v = Math.min(1, Math.abs(ctx.velocity()) * 0.01);
          pose.spread = lerp(1.9, 0.05, smooth(seg(prog, 0.05, 0.55))) + v * 0.5;
          pose.blend = lerp(0.26, 0.55, smooth(seg(prog, 0.3, 0.6)));
          pose.orbit = prog * Math.PI * 1.5 + t * 0.05;
          pose.height = lerp(0.9, 0.2, prog);
          pose.dist = lerp(7, ctx.mobile() ? 7.4 : 5.6, smooth(seg(prog, 0, 0.7)));
          void rect;
          ray.draw(pose, t);
        },
      })
    : null;

  return {
    el,
    visible: (on) => {
      if (mode) mode.on = on;
    },
    dispose: () => ray?.dispose(),
    update: (p) => {
      prog = p;
      const n = chars.length;
      chars.forEach((c, i) => {
        const k = easeOut(seg(p, 0.12 + (i / n) * 0.22, 0.24 + (i / n) * 0.22));
        c.style.transform = `translateY(${(1 - k) * 105}%)`;
        c.style.opacity = String(k);
      });
      const a = easeOut(seg(p, 0.42, 0.52));
      actions.style.opacity = String(a);
      actions.style.transform = `translateY(${(1 - a) * 30}px)`;
      actions.style.pointerEvents = a > 0.5 ? 'auto' : 'none';
      foot.style.opacity = String(seg(p, 0.5, 0.6));
    },
  };
};
