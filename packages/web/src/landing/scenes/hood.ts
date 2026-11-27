// UNDER THE HOOD — the flow is drawn as scroll moves: pathLength=1 lines with dashoffset 1 → 0,
// nodes switch on, and a glowing packet travels each edge. One step of text is current at a time.
import { STEP_STARTS } from '../components/FlowDiagram';
import type { Ctx, Driver } from './types';
import { $, $$, seg, smooth } from './util';

const range = (el: Element, attr: string): [number, number] => {
  const [a, b] = (el.getAttribute(attr) ?? '0,1').split(',').map(Number);
  return [a, b];
};

export const hood = (ctx: Ctx): Driver => {
  const el = $(ctx.root, '[data-scene="hood"]');
  const draws = $$<SVGGeometryElement>(el, '[data-draw]').map((node) => ({ node, r: range(node, 'data-draw') }));
  const ons = $$<SVGElement>(el, '[data-on]').map((node) => ({ node, at: Number(node.getAttribute('data-on')) }));
  const packets = $$<SVGCircleElement>(el, '[data-packet]').map((node) => {
    const path = el.querySelector<SVGPathElement>(`#${node.getAttribute('data-packet') ?? ''}`);
    if (path === null) throw new Error('hood: packet path missing');
    return { node, path, len: 0, r: range(node, 'data-range') };
  });
  const steps = $$(el, '.jp-steps li');
  const title = $(el, '.jp-hood-title');
  let current = -1;

  const measure = () => {
    for (const pk of packets) pk.len = pk.path.getTotalLength();
  };

  return {
    el,
    visible: (on) => {
      if (on) measure();
    },
    resize: measure,
    update: (p) => {
      title.style.opacity = String(1 - seg(p, 0.9, 1) * 0.6);
      for (const d of draws) d.node.style.strokeDashoffset = String(1 - smooth(seg(p, d.r[0], d.r[1])));
      for (const o of ons) o.node.classList.toggle('on', p >= o.at);
      for (const pk of packets) {
        const k = seg(p, pk.r[0], pk.r[1]);
        const live = k > 0 && k < 1;
        pk.node.style.opacity = live ? '1' : '0';
        if (live && pk.len > 0) {
          const pt = pk.path.getPointAtLength(smooth(k) * pk.len);
          pk.node.setAttribute('cx', String(pt.x));
          pk.node.setAttribute('cy', String(pt.y));
        }
      }
      let k = 0;
      STEP_STARTS.forEach((s, i) => {
        if (p >= s) k = i;
      });
      if (k !== current) {
        steps.forEach((li, i) => li.classList.toggle('on', i === k));
        current = k;
      }
      el.classList.toggle('is-done', p > 0.9);
    },
    still: () => {
      if (ctx.reduce) steps.forEach((li) => li.classList.add('on'));
    },
  };
};
