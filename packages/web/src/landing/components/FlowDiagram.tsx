// The "under the hood" line drawing. Two layouts of the same graph (wide for desktop, tall for phones);
// the hood driver animates every [data-draw], [data-on] and [data-packet] element by scroll progress.
import type { Copy, FlowNode } from '../content';

type NodeId = FlowNode['id'];
type EdgeId = keyof Copy['hood']['edges'];
type Anchor = 'start' | 'middle' | 'end';

interface Layout {
  readonly name: 'wide' | 'tall';
  readonly vb: readonly [number, number];
  readonly r: number;
  readonly font: number;
  readonly nodes: Readonly<Record<NodeId, readonly [number, number, 'below' | 'right' | 'left']>>;
  readonly zones: Readonly<Record<'private' | 'public', readonly [number, number, number, number]>>;
  readonly edges: Readonly<Record<EdgeId, { readonly d: string; readonly at: readonly [number, number, Anchor] }>>;
}

const WIDE: Layout = {
  name: 'wide',
  vb: [1200, 600],
  r: 46,
  font: 18,
  nodes: { issuer: [150, 150, 'below'], device: [420, 400, 'below'], chain: [820, 400, 'below'], company: [1060, 150, 'below'] },
  zones: { private: [280, 250, 290, 300], public: [660, 40, 520, 510] },
  edges: {
    signed: { d: 'M150 196 C150 330 250 400 374 400', at: [180, 330, 'start'] },
    request: { d: 'M1014 150 C900 150 820 230 820 354', at: [880, 190, 'start'] },
    proof: { d: 'M466 400 L774 400', at: [620, 385, 'middle'] },
    result: { d: 'M866 400 C980 400 1060 330 1060 196', at: [1000, 330, 'end'] },
  },
};

const TALL: Layout = {
  name: 'tall',
  vb: [360, 580],
  r: 30,
  font: 14,
  nodes: { issuer: [90, 60, 'right'], device: [90, 210, 'right'], chain: [270, 360, 'left'], company: [270, 510, 'left'] },
  zones: { private: [16, 150, 236, 110], public: [128, 300, 218, 262] },
  edges: {
    signed: { d: 'M90 90 L90 180', at: [102, 140, 'start'] },
    request: { d: 'M258 480 L258 390', at: [248, 440, 'end'] },
    proof: { d: 'M118 222 C190 250 250 290 262 332', at: [36, 292, 'start'] },
    result: { d: 'M282 390 L282 480', at: [292, 440, 'start'] },
  },
};

/** Scroll windows (fractions of the scene) for each element. */
const TIMING = {
  zones: [0.02, 0.12],
  nodeOn: { issuer: 0.08, device: 0.1, company: 0.3, chain: 0.32 } as Record<NodeId, number>,
  edges: {
    signed: { draw: [0.12, 0.22], packet: [0.18, 0.3] },
    request: { draw: [0.32, 0.42], packet: [0.38, 0.5] },
    proof: { draw: [0.52, 0.62], packet: [0.58, 0.7] },
    result: { draw: [0.72, 0.82], packet: [0.78, 0.9] },
  } as Record<EdgeId, { draw: [number, number]; packet: [number, number] }>,
} as const;
/** Progress at which each explanatory step becomes the current one. */
export const STEP_STARTS = [0, 0.3, 0.5, 0.7] as const;

const EDGE_COLOR: Record<EdgeId, string> = { signed: 'var(--jp-magenta)', request: 'var(--jp-cobalt)', proof: 'var(--jp-lime)', result: 'var(--jp-lime)' };

// Split a label into two lines at its middle space when the tall layout needs it.
const labelLines = (text: string, narrow: boolean): string[] => {
  if (!narrow || text.length < 9) return [text];
  const mid = text.lastIndexOf(' ', Math.ceil(text.length / 2) + 2);
  return mid > 0 ? [text.slice(0, mid), text.slice(mid + 1)] : [text];
};

const Diagram = ({ L, c }: { readonly L: Layout; readonly c: Copy['hood'] }) => {
  const zone = (id: 'private' | 'public', label: string, color: string) => {
    const [x, y, w, h] = L.zones[id];
    return (
      <g className={`jp-zone jp-zone-${id}`}>
        <rect x={x} y={y} width={w} height={h} rx={L.r * 0.6} pathLength={1} data-draw={TIMING.zones.join(',')} stroke={color} />
        <text x={x + w - 14} y={y + h - 12} fontSize={L.font * 0.8} textAnchor="end" data-on={TIMING.zones[1]} fill={color}>
          {label}
        </text>
      </g>
    );
  };
  return (
    <svg className={`jp-flow jp-flow-${L.name}`} viewBox={`0 0 ${L.vb[0]} ${L.vb[1]}`} aria-hidden="true">
      <defs>
        <filter id={`jp-glow-${L.name}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {zone('private', c.privateZone, 'var(--jp-magenta)')}
      {zone('public', c.publicZone, 'var(--jp-cobalt)')}
      {(Object.keys(L.edges) as EdgeId[]).map((id) => {
        const e = L.edges[id];
        const t = TIMING.edges[id];
        const lines = labelLines(c.edges[id], L.name === 'tall');
        return (
          <g key={id} className="jp-edge" style={{ color: EDGE_COLOR[id] }}>
            <path id={`jp-edge-${L.name}-${id}`} d={e.d} pathLength={1} data-draw={t.draw.join(',')} />
            <text x={e.at[0]} y={e.at[1]} fontSize={L.font * 0.85} textAnchor={e.at[2]} data-on={t.draw[1]}>
              {lines.map((line, i) => (
                <tspan key={i} x={e.at[0]} dy={i === 0 ? 0 : L.font * 1.05}>
                  {line}
                </tspan>
              ))}
            </text>
            <circle r={L.r * 0.14} data-packet={`jp-edge-${L.name}-${id}`} data-range={t.packet.join(',')} filter={`url(#jp-glow-${L.name})`} />
          </g>
        );
      })}
      {c.nodes.map((n) => {
        const [x, y, side] = L.nodes[n.id];
        const lx = side === 'below' ? x : side === 'right' ? x + L.r + 12 : x - L.r - 12;
        const ly = side === 'below' ? y + L.r + L.font + 12 : y - 2;
        const anchor: Anchor = side === 'below' ? 'middle' : side === 'right' ? 'start' : 'end';
        return (
          <g key={n.id} className={`jp-node jp-node-${n.id}`} data-on={TIMING.nodeOn[n.id]}>
            <circle cx={x} cy={y} r={L.r} pathLength={1} />
            <circle cx={x} cy={y} r={L.r * 0.62} className="jp-node-core" />
            <text x={lx} y={ly} fontSize={L.font * 1.05} textAnchor={anchor} className="jp-node-name">
              {n.name}
            </text>
            <text x={lx} y={ly + L.font * 1.1} fontSize={L.font * 0.78} textAnchor={anchor} className="jp-node-note">
              {n.note}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const FlowDiagram = ({ c }: { readonly c: Copy['hood'] }) => (
  <>
    <Diagram L={WIDE} c={c} />
    <Diagram L={TALL} c={c} />
  </>
);
