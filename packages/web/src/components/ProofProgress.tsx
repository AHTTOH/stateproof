// Proof generation status without numeric progress: a spinning ring with elapsed seconds while
// the WASM prover works, then the measured time and proof size.
import { useI18n } from '../app/i18n';
import { useElapsed } from '../app/useElapsed';
import type { MessageKey } from '../app/messages';

export type ProofState =
  | { readonly kind: 'running'; readonly phase: string }
  | { readonly kind: 'done'; readonly proveMs: number; readonly proofBytes: number | null }
  | { readonly kind: 'error'; readonly message: string };

export interface PhaseDef {
  readonly id: string;
  readonly label: MessageKey;
}

export const ProofProgress = ({
  state,
  title,
  phases,
  note,
}: {
  readonly state: ProofState;
  readonly title: string;
  readonly phases?: readonly PhaseDef[];
  readonly note?: string;
}) => {
  const { t } = useI18n();
  const seconds = useElapsed(state.kind === 'running');
  const activeIndex = state.kind === 'running' && phases ? phases.findIndex((p) => p.id === state.phase) : -1;
  return (
    <div className="proof-box" data-state={state.kind} role="status" aria-live="polite">
      <div className="ring-wrap" aria-hidden="true">
        <svg viewBox="0 0 72 72">
          <defs>
            <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8b5cff" />
              <stop offset="1" stopColor="#c6ff3d" />
            </linearGradient>
          </defs>
          <circle className="ring-track" cx="36" cy="36" r="30" />
          {state.kind === 'running' && <circle className="ring-arc" cx="36" cy="36" r="30" strokeDasharray="60 200" />}
          {state.kind === 'done' && <circle className="ring-done" cx="36" cy="36" r="30" />}
        </svg>
        <b>{state.kind === 'running' ? t('proof.seconds', { s: seconds }) : state.kind === 'done' ? '✓' : '!'}</b>
      </div>
      <div className="proof-text">
        <strong>{title}</strong>
        {state.kind === 'running' && (
          <>
            <p>{t('proof.running')}</p>
            <div className="progress-bar" aria-hidden="true">
              <i />
            </div>
          </>
        )}
        {state.kind === 'done' && (
          <p>
            {state.proofBytes === null
              ? t('proof.doneNoSize', { s: (state.proveMs / 1000).toFixed(1) })
              : t('proof.done', { s: (state.proveMs / 1000).toFixed(1), bytes: state.proofBytes.toLocaleString() })}
          </p>
        )}
        {state.kind === 'error' && <p>{t('proof.error', { message: state.message })}</p>}
        {phases && (
          <div className="phases">
            {phases.map((p, i) => (
              <span
                key={p.id}
                data-state={state.kind === 'done' || (activeIndex > i && state.kind === 'running') ? 'done' : activeIndex === i ? 'active' : 'idle'}
              >
                {t(p.label)}
              </span>
            ))}
          </div>
        )}
        {note && <p className="xs muted">{note}</p>}
      </div>
    </div>
  );
};
