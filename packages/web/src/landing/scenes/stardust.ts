// Stardust cursor: every pointer move drops four glowing bits that fall with a little gravity and fade.
const COLORS = ['#ffffff', '#9aa6ff', '#ff3fd0', '#c6ff3d'];

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  c: string;
}

export const createStardust = (root: HTMLElement) => {
  const canvas = document.createElement('canvas');
  canvas.className = 'jp-dust';
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('2D canvas unavailable for stardust');
  const bits: Bit[] = [];
  let dirty = false;
  const fit = () => {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  };
  const onMove = (e: PointerEvent) => {
    if (bits.length > 400) return;
    for (let i = 0; i < 4; i++) {
      bits.push({ x: e.clientX, y: e.clientY, vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1.6, life: 1, c: COLORS[i % COLORS.length] });
    }
  };
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('pointermove', onMove, { passive: true });
  return {
    tick: () => {
      if (bits.length === 0 && !dirty) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        p.vy += 0.05;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.018;
        if (p.life <= 0) {
          bits.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.c;
        ctx.shadowColor = p.c;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2 * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      dirty = bits.length > 0;
    },
    dispose: () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('pointermove', onMove);
      canvas.remove();
    },
  };
};
