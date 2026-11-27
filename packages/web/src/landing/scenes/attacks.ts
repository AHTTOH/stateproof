// ATTACKS — five attempts fly at a hex shield one after another. Each one glitches on impact, shatters into
// slices, and the refusal reason lands. The last one is the company digging for the exact salary.
import { createShield, type ShieldPose } from '../webgl/shield';
import type { Ctx, Driver } from './types';
import { $, $$, clamp01, easeOut, lerp, mulberry32, seg, smooth } from './util';

const INTRO = 0.07;

export const attacks = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="attacks"]');
  const pin = $(el, '.jp-pin');
  const title = $(el, '.jp-atk-title');
  const items = $$(el, '.jp-atk');
  const climax = $(el, '.jp-atk-climax');
  const n = items.length;
  const parts = items.map((it) => ({
    name: $(it, '.jp-atk-name'),
    move: $(it, '.jp-atk-move'),
    card: $(it, '.jp-atk-card'),
    shards: $$(it, '.jp-shard'),
    verdict: $(it, '.jp-atk-verdict'),
  }));
  const r = mulberry32(41);
  const shardVec = parts.map((pt) => pt.shards.map(() => ({ x: r() * 2 - 1, y: r() * 2 - 1, rot: r() * 120 - 60 })));
  // Each attack comes from a different side of the screen.
  const origins: [number, number][] = [
    [1.25, -0.2],
    [-0.35, 1.2],
    [1.3, 1.1],
    [-0.3, -0.25],
    [0.5, -0.45],
  ];
  const shield = ctx.reduce ? null : createShield(ctx.stage.renderer);
  const pose: ShieldPose = { cx: 0.64, cy: 0.5, radius: 0.3, hit: 0, hitX: 0.64, hitY: 0.5, climax: 0, glitch: 0, intro: 0 };
  const place = () => {
    const m = ctx.mobile();
    pose.cx = m ? 0.5 : 0.64;
    pose.cy = m ? 0.52 : 0.5;
    const ar = innerWidth / innerHeight;
    pose.radius = m ? Math.min(0.2, ar * 0.42) : 0.3;
  };
  place();

  const mode = shield
    ? ctx.stage.add({
        pin,
        draw: (t, _dt, rect) => {
          pose.glitch = Math.max(pose.glitch, Math.min(1, Math.abs(ctx.velocity()) * 0.01));
          shield.draw(pose, t, rect);
        },
      })
    : null;

  return {
    el,
    visible: (on) => {
      if (mode) mode.on = on;
    },
    resize: place,
    dispose: () => shield?.dispose(),
    update: (p, t) => {
      const W = pin.clientWidth;
      const H = pin.clientHeight;
      const intro = seg(p, 0, INTRO);
      title.style.opacity = String(1 - seg(p, INTRO * 0.7, INTRO * 1.3));
      title.style.transform = `translateY(${seg(p, INTRO * 0.7, INTRO * 1.3) * -40}px)`;
      pose.intro = 0.35 + 0.65 * smooth(intro);
      pose.hit = 0;
      pose.glitch = 0;
      pose.climax = 0;

      const span = (1 - INTRO) / n;
      parts.forEach((pt, i) => {
        const a = INTRO + i * span;
        const s = (p - a) / span;
        const active = s >= 0 && s < 1;
        const last = i === n - 1;
        const fade = last ? 0 : seg(s, 0.9, 1);
        const show = active || (last && s >= 1);
        const it = items[i];
        it.style.visibility = show ? 'visible' : 'hidden';
        if (!show) return;
        const sc = Math.min(s, 1);

        // Name and move.
        const nameIn = easeOut(seg(sc, 0, 0.1));
        pt.name.style.opacity = String(nameIn * (1 - fade));
        pt.name.style.transform = `translateX(${(1 - nameIn) * -60}px)`;
        pt.move.style.opacity = String(seg(sc, 0.05, 0.14) * (1 - fade));

        // Flight to the shield centre.
        const fly = seg(sc, 0.12, 0.42);
        const e = fly * fly;
        const [ox, oy] = origins[i % origins.length];
        const cx = pose.cx * W;
        const cy = pose.cy * H;
        const x = lerp(ox * W, cx, e);
        const y = lerp(oy * H, cy, e);
        const impact = seg(sc, 0.42, 0.5);
        const burst = easeOut(seg(sc, 0.46, 0.72));
        const glitchOn = sc > 0.4 && sc < 0.54;
        pt.card.style.opacity = fly > 0 ? String(1 - seg(sc, 0.62, 0.75)) : '0';
        pt.card.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${(1 - e) * (i % 2 ? 24 : -24)}deg) scale(${lerp(1.5, 0.9, e)})`;
        pt.card.classList.toggle('is-glitch', glitchOn && !ctx.reduce);
        pt.shards.forEach((sh, k) => {
          const v = shardVec[i][k];
          const jitter = glitchOn ? Math.sin(t * 70 + k * 3) * 10 * (1 - impact * 0.5) : 0;
          sh.style.transform =
            burst > 0 ? `translate(${v.x * 320 * burst}px, ${v.y * 220 * burst + burst * burst * 160}px) rotate(${v.rot * burst}deg)` : `translateX(${jitter}px)`;
        });

        // Shield reaction.
        if (sc >= 0.42 && sc < 0.9) {
          pose.hit = Math.max(pose.hit, 1 - seg(sc, 0.42, 0.85));
          pose.hitX = pose.cx + (ox - pose.cx) * 0.08;
          pose.hitY = pose.cy + (oy - pose.cy) * 0.08;
          pose.glitch = Math.max(pose.glitch, glitchOn ? 1 - impact * 0.4 : 0);
        }
        if (last) pose.climax = smooth(seg(sc, 0.44, 0.6));

        // Verdict.
        const v = easeOut(seg(sc, 0.52, 0.64));
        pt.verdict.style.opacity = String(v * (1 - fade));
        pt.verdict.style.transform = `translateY(${(1 - v) * 40}px)`;
        pt.verdict.style.setProperty('--rgb', String(clamp01(1 - seg(sc, 0.52, 0.7)) * 6));
      });
      climax.style.opacity = String(smooth(seg(p, INTRO + (n - 1) * span + span * 0.72, INTRO + (n - 1) * span + span * 0.85)));
    },
  };
};
