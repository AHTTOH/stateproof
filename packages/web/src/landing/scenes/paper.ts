// THE PAPER — a withholding-receipt-like document assembles row by row; the one field the employer needs
// glows lime, then every other field lights magenta and flies, as a chip, into the faceless company block.
import type { Ctx, Driver } from './types';
import { $, $$, clamp01, easeOut, lerp, seg, smooth } from './util';

const LEAK_START = 0.3;
const LEAK_STEP = 0.12;

export const paper = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="paper"]');
  const pin = $(el, '.jp-pin');
  const l1 = $(el, '.jp-l1');
  const l2 = $(el, '.jp-l2');
  const doc = $(el, '.jp-paper-doc');
  const head = $(doc, '.jp-doc-head');
  const rows = $$(doc, '.jp-row');
  const leaks = rows.filter((r) => r.dataset.kind === 'leak');
  const need = rows.find((r) => r.dataset.kind === 'need');
  const company = $(el, '.jp-company');
  const chips = $$(el, '.jp-chip');

  const slot = (i: number, box: DOMRect, pinBox: DOMRect): [number, number] => {
    const cols = ctx.mobile() ? 2 : 1;
    const top = ctx.mobile() ? 44 : 64;
    const gap = ctx.mobile() ? 30 : 38;
    return [box.left - pinBox.left + 14 + (i % cols) * (box.width / cols), box.top - pinBox.top + top + Math.floor(i / cols) * gap];
  };

  return {
    el,
    still: () => {
      // Reduced motion keeps the finished picture: every field lit, chips hidden (CSS).
      rows.forEach((r) => r.style.setProperty('--lit', '1'));
    },
    update: (p) => {
      l1.style.setProperty('--show', String(smooth(seg(p, 0, 0.08))));
      l2.style.setProperty('--show', String(smooth(seg(p, LEAK_START, LEAK_START + 0.08))));
      head.style.setProperty('--show', String(smooth(seg(p, 0.02, 0.08))));
      rows.forEach((r, i) => {
        const k = easeOut(seg(p, 0.04 + i * 0.014, 0.1 + i * 0.014));
        r.style.opacity = String(k);
        r.style.transform = k < 1 ? `translateX(${(1 - k) * -48}px)` : '';
      });
      need?.style.setProperty('--lit', String(smooth(seg(p, 0.18, 0.24))));
      doc.style.setProperty('--dim', String(seg(p, 0.86, 0.96) * 0.6));
      company.style.setProperty('--full', String(smooth(seg(p, 0.84, 0.94))));

      const pinBox = pin.getBoundingClientRect();
      const box = company.getBoundingClientRect();
      leaks.forEach((row, i) => {
        const ts = LEAK_START + i * LEAK_STEP;
        row.style.setProperty('--lit', String(smooth(seg(p, ts, ts + 0.025))));
        const chip = chips[i];
        const fly = smooth(seg(p, ts + 0.02, ts + 0.07));
        if (fly <= 0) {
          chip.style.opacity = '0';
          return;
        }
        const label = row.querySelector('.jp-row-label')?.getBoundingClientRect() ?? row.getBoundingClientRect();
        const [tx, ty] = slot(i, box, pinBox);
        const fx = label.left - pinBox.left;
        const fy = label.top - pinBox.top;
        const x = lerp(fx, tx, fly);
        const y = lerp(fy, ty, fly) - Math.sin(fly * Math.PI) * 90;
        chip.style.opacity = String(clamp01(fly * 4));
        chip.style.transform = `translate(${x}px, ${y}px) rotate(${Math.sin(fly * Math.PI) * -8}deg) scale(${1 + Math.sin(fly * Math.PI) * 0.15})`;
      });
    },
  };
};
