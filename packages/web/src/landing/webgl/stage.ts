// One fixed WebGL canvas shared by every GL scene. Each mode draws only inside its own sticky pin
// rectangle (viewport + scissor), so two scenes can share the screen while one hands off to the next.
// Creating a canvas per scene exhausts WebGL contexts on phones.
import * as THREE from 'three';

export interface GLMode {
  readonly pin: HTMLElement;
  draw(time: number, dt: number, rect: DOMRect): void;
  resize?(w: number, h: number): void;
  on: boolean;
}

export interface Stage {
  readonly renderer: THREE.WebGLRenderer;
  add(mode: Omit<GLMode, 'on'>): GLMode;
  frame(time: number, dt: number): void;
  markDirty(): void;
  size(): [number, number];
  dispose(): void;
}

export const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const QUAD_CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export const fullscreenQuad = (material: THREE.Material): THREE.Scene => {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  return scene;
};

export const dprCap = (mobile: boolean): number => Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);

export const createStage = (canvas: HTMLCanvasElement, opts: { reduce: boolean; mobile: () => boolean }): Stage => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 1);
  const modes: GLMode[] = [];
  let W = 1;
  let H = 1;
  let dirty = true;
  let painted = false;

  const fit = () => {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(dprCap(opts.mobile()));
    renderer.setSize(W, H, false);
    for (const m of modes) m.resize?.(W, H);
    dirty = true;
  };
  const clearAll = () => {
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.clear();
  };

  const frame = (time: number, dt: number) => {
    const live = modes.filter((m) => m.on);
    if (live.length === 0) {
      if (painted) {
        clearAll();
        painted = false;
      }
      return;
    }
    // Reduced motion: nothing moves on its own, so repaint only after a scroll or resize.
    if (opts.reduce && !dirty) return;
    dirty = false;
    clearAll();
    for (const m of live) {
      const r = m.pin.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= H || r.height <= 0) continue;
      const top = Math.max(0, r.top);
      const bottom = Math.min(H, r.bottom);
      renderer.setViewport(r.left, H - r.bottom, r.width, r.height);
      renderer.setScissor(r.left, H - bottom, r.width, bottom - top);
      renderer.setScissorTest(true);
      m.draw(time, dt, r);
    }
    renderer.setScissorTest(false);
    painted = true;
  };

  const add = (mode: Omit<GLMode, 'on'>): GLMode => {
    const m: GLMode = { ...mode, on: false };
    modes.push(m);
    m.resize?.(W, H);
    return m;
  };

  window.addEventListener('resize', fit);
  fit();
  return {
    renderer,
    add,
    frame,
    markDirty: () => {
      dirty = true;
    },
    size: () => [W, H],
    dispose: () => {
      window.removeEventListener('resize', fit);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
};
