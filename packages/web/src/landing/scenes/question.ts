// ONE QUESTION — the company's condition types itself out, a lime YES stamp slams onto it, then the
// screen splits: what the company sees on one side, what never left the phone on the other.
import type { Ctx, Driver } from './types';
import { $, $$, easeOut, seg, smooth } from './util';

export const question = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="question"]');
  const ask = $(el, '.jp-ask');
  const typed = $$(el, '.jp-type');
  const caret = $(el, '.jp-caret');
  const stamp = $(el, '.jp-stamp');
  const halves = $$(el, '.jp-half');
  const line = $(el, '.jp-split-line');
  const sees = $$(el, '.jp-sees li');
  const kept = $$(el, '.jp-kept li');
  const heads = $$(el, '.jp-half h3');
  let lastN = -1;

  return {
    el,
    update: (p, t) => {
      const n = Math.round(seg(p, 0.03, 0.22) * typed.length);
      if (n !== lastN) {
        typed.forEach((c, i) => c.classList.toggle('on', i < n));
        lastN = n;
      }
      caret.style.opacity = p < 0.26 ? String(Math.round((Math.sin(t * 8) + 1) / 2)) : '0';

      const s = seg(p, 0.24, 0.31);
      const slam = easeOut(s);
      stamp.style.opacity = s > 0 ? '1' : '0';
      stamp.style.transform = `translateY(-50%) rotate(${-14 + slam * 6}deg) scale(${3.2 - slam * 2.2})`;
      stamp.style.setProperty('--ring', String(seg(p, 0.3, 0.4)));
      ask.style.setProperty('--shake', s > 0.85 && p < 0.33 ? String(Math.sin(t * 90) * 4) : '0');

      const up = smooth(seg(p, 0.42, 0.56));
      const mobile = ctx.mobile();
      ask.style.transform = `translateY(${up * (mobile ? -22 : -24)}vh) scale(${1 - up * (mobile ? 0.3 : 0.45)})`;

      const open = smooth(seg(p, 0.5, 0.64));
      const cut = (1 - open) * 50;
      if (mobile) {
        halves[0].style.clipPath = `inset(${cut * 2}% 0 0 0)`;
        halves[1].style.clipPath = `inset(0 0 ${cut * 2}% 0)`;
        line.style.transform = `scaleX(${open})`;
      } else {
        halves[0].style.clipPath = `inset(0 0 0 ${cut * 2}%)`;
        halves[1].style.clipPath = `inset(0 ${cut * 2}% 0 0)`;
        line.style.transform = `scaleY(${open})`;
      }
      heads.forEach((h) => (h.style.opacity = String(seg(p, 0.58, 0.64))));
      sees.forEach((li, i) => {
        const k = easeOut(seg(p, 0.62 + i * 0.05, 0.68 + i * 0.05));
        li.style.opacity = String(k);
        li.style.transform = `translateY(${(1 - k) * 24}px)`;
      });
      kept.forEach((li, i) => {
        const a = 0.64 + i * 0.045;
        const k = easeOut(seg(p, a, a + 0.05));
        li.style.opacity = String(k);
        li.style.setProperty('--bar', String(smooth(seg(p, a + 0.06, a + 0.12))));
      });
    },
  };
};
