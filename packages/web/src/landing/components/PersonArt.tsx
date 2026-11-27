// Procedural card art for the three people. Seeded, so every visit draws the same picture; no photos.
import { useMemo } from 'react';
import type { Person } from '../content';
import { mulberry32 } from '../scenes/util';

const W = 400;
const H = 300;

// Career switcher: salary bars rising over the years, with the threshold line the employer asked about.
const Switcher = () => {
  const bars = useMemo(() => {
    const r = mulberry32(11);
    return Array.from({ length: 14 }, (_, i) => 40 + i * 13 + r() * 30);
  }, []);
  const threshold = 150;
  return (
    <>
      <defs>
        <linearGradient id="jp-bar" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#0000fe" />
          <stop offset="1" stopColor="#8b5cff" />
        </linearGradient>
      </defs>
      {bars.map((h, i) => {
        const pass = h >= threshold;
        return (
          <rect
            key={i}
            x={24 + i * 26}
            y={H - 20 - h}
            width={18}
            height={h}
            rx={3}
            fill={pass ? 'url(#jp-bar)' : '#1a1c3a'}
            opacity={pass ? 1 : 0.9}
          />
        );
      })}
      <line x1={10} x2={W - 10} y1={H - 20 - threshold} y2={H - 20 - threshold} stroke="#c6ff3d" strokeWidth={2} strokeDasharray="6 6" />
      <text x={W - 14} y={H - 30 - threshold} fill="#c6ff3d" fontSize={16} fontWeight={700} textAnchor="end">
        ≥ X
      </text>
    </>
  );
};

// Part-timer: a halftone sun whose dots swell toward the centre.
const PartTime = () => {
  const dots = useMemo(() => {
    const out: { x: number; y: number; r: number; c: string }[] = [];
    const cx = W * 0.62;
    const cy = H * 0.5;
    for (let y = 10; y < H; y += 16) {
      for (let x = 10 + ((y / 16) % 2) * 8; x < W; x += 16) {
        const d = Math.hypot(x - cx, y - cy) / 150;
        const rad = Math.max(0, 7 * (1 - d * d));
        if (rad > 0.6) out.push({ x, y, r: rad, c: d < 0.45 ? '#c6ff3d' : d < 0.8 ? '#ff3fd0' : '#8b5cff' });
      }
    }
    return out;
  }, []);
  return (
    <>
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={d.c} />
      ))}
      <text x={24} y={H - 28} fill="#fff" fontSize={40} fontWeight={800}>
        18+
      </text>
    </>
  );
};

// Recruiter: a wall of pseudonymous tiles; one answers YES.
const Recruiter = () => {
  const tiles = useMemo(() => {
    const r = mulberry32(29);
    const out: { x: number; y: number; hex: string; o: number }[] = [];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 7; col++) {
        const hex = Math.floor(r() * 0xffff)
          .toString(16)
          .padStart(4, '0');
        out.push({ x: 18 + col * 54, y: 16 + row * 40, hex, o: 0.25 + r() * 0.5 });
      }
    }
    return out;
  }, []);
  return (
    <>
      {tiles.map((t, i) => {
        const yes = i === 24;
        return (
          <g key={i}>
            <rect x={t.x} y={t.y} width={48} height={32} rx={4} fill={yes ? '#c6ff3d' : '#8b5cff'} opacity={yes ? 1 : t.o * 0.5} />
            <text x={t.x + 24} y={t.y + 21} fontSize={yes ? 13 : 11} fontWeight={yes ? 800 : 500} textAnchor="middle" fill={yes ? '#000' : '#d9ccff'} fontFamily="ui-monospace, Consolas, monospace">
              {yes ? 'YES' : t.hex}
            </text>
          </g>
        );
      })}
    </>
  );
};

export const PersonArt = ({ id }: { readonly id: Person['id'] }) => (
  <svg className="jp-card-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {id === 'switcher' ? <Switcher /> : id === 'parttime' ? <PartTime /> : <Recruiter />}
  </svg>
);
