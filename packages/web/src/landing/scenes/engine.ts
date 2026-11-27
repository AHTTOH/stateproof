// Motion engine for the landing page: Lenis smooth scroll on the GSAP ticker, one shared WebGL stage,
// the stardust cursor, and a per-frame loop that hands each visible scene its scroll progress.
// Returns a cleanup that removes every listener, canvas and GL resource it created.
import gsap from 'gsap';
import Lenis from 'lenis';
import { createStage } from '../webgl/stage';
import { createParticles } from '../webgl/particles';
import type { Ctx, Driver, Pointer } from './types';
import { clamp01 } from './util';
import { createStardust } from './stardust';
import { hero } from './hero';
import { paper } from './paper';
import { seal } from './seal';
import { question } from './question';
import { attacks } from './attacks';
import { people } from './people';
import { hood } from './hood';
import { cta } from './cta';

const MOBILE_QUERY = '(max-width: 899px)';

export const startLanding = (root: HTMLElement): (() => void) => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const mobileQ = window.matchMedia(MOBILE_QUERY);
  const mobile = () => mobileQ.matches;
  root.classList.toggle('is-reduced', reduce);
  root.classList.add('is-live');
  document.documentElement.classList.add('jp-root');

  const canvas = document.createElement('canvas');
  canvas.className = 'jp-gl';
  canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  const stage = createStage(canvas, { reduce, mobile });
  const particles = createParticles(stage.renderer, mobile() ? 6000 : 10000, reduce);

  const lenis = reduce ? null : new Lenis({ lerp: 0.08, autoRaf: false });
  let vel = 0;
  const pointer: Pointer = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0, moved: 0, active: false };
  const onPointerEnd = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') pointer.active = false;
  };
  const onPointer = (e: PointerEvent) => {
    pointer.active = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.nx = (e.clientX / innerWidth) * 2 - 1;
    pointer.ny = -(e.clientY / innerHeight) * 2 + 1;
    pointer.moved = performance.now();
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerup', onPointerEnd, { passive: true });
  window.addEventListener('pointercancel', onPointerEnd, { passive: true });

  const ctx: Ctx = { root, reduce, finePointer, mobile, velocity: () => vel, pointer, stage, particles };
  const drivers: Driver[] = [hero(ctx), paper(ctx), seal(ctx), question(ctx), attacks(ctx), people(ctx), hood(ctx), cta(ctx)];
  const shown = new Map<Driver, boolean>();
  const dust = reduce || !finePointer ? null : createStardust(root);
  const bar = root.querySelector<HTMLElement>('.jp-progress i');

  const measure = (d: Driver, H: number) => {
    const r = d.el.getBoundingClientRect();
    const on = r.bottom > -40 && r.top < H + 40;
    const span = r.height - H;
    return { on, p: span > 0 ? clamp01(-r.top / span) : 0 };
  };

  const setVisible = (d: Driver, on: boolean) => {
    if (shown.get(d) === on) return;
    shown.set(d, on);
    d.visible?.(on);
  };

  const onResize = () => {
    for (const d of drivers) d.resize?.();
    if (reduce) for (const d of drivers) d.still?.();
    stage.markDirty();
  };
  window.addEventListener('resize', onResize);
  const onScroll = () => stage.markDirty();
  if (reduce) window.addEventListener('scroll', onScroll, { passive: true });
  if (reduce) for (const d of drivers) d.still?.();

  let last = performance.now() / 1000;
  const tick = (time: number) => {
    const dt = Math.min(0.05, Math.max(0, time - last));
    last = time;
    lenis?.raf(time * 1000);
    const raw = lenis ? lenis.velocity : 0;
    vel += (raw - vel) * 0.2;
    const H = window.innerHeight;
    for (const d of drivers) {
      const m = measure(d, H);
      setVisible(d, m.on);
      if (m.on && !reduce) d.update(m.p, time, dt);
    }
    if (bar !== null) {
      const max = document.documentElement.scrollHeight - H;
      bar.style.transform = `scaleX(${max > 0 ? clamp01(window.scrollY / max) : 0})`;
    }
    dust?.tick();
    stage.frame(time, dt);
  };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  return () => {
    gsap.ticker.remove(tick);
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('pointerup', onPointerEnd);
    window.removeEventListener('pointercancel', onPointerEnd);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll);
    for (const d of drivers) d.dispose?.();
    dust?.dispose();
    lenis?.destroy();
    particles.dispose();
    stage.dispose();
    canvas.remove();
    root.classList.remove('is-live', 'is-reduced');
    document.documentElement.classList.remove('jp-root');
  };
};
