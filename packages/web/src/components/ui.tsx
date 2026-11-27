// Small shared pieces: verdict marks, copy helpers, pseudonym chips, circuit refusal text.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';

export const Pill = ({ tone, children }: { readonly tone?: 'ok' | 'bad' | 'warn' | 'info' | 'private'; readonly children: ReactNode }) => (
  <span className="pill" data-tone={tone}>
    {children}
  </span>
);

const BURST = Array.from({ length: 12 }, (_, i) => i * 30);

// The verified seal: the stamp lands, the ring draws itself, the check follows.
export const SealStamp = ({ label = 'VERIFIED', size = 168 }: { readonly label?: string; readonly size?: number }) => (
  <div className="seal" style={{ '--size': `${size}px` } as CSSProperties} role="img" aria-label={label}>
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <path id="seal-text-path" d="M 50 50 m -36 0 a 36 36 0 1 1 72 0 a 36 36 0 1 1 -72 0" />
      </defs>
      <circle className="core" cx="50" cy="50" r="44" />
      <circle className="ring" cx="50" cy="50" r="46" pathLength={1} />
      <circle className="ring-inner" cx="50" cy="50" r="40" />
      <text>
        <textPath href="#seal-text-path" startOffset="0">
          {`${label} · ${label} · ${label} ·`}
        </textPath>
      </text>
      <path className="check" d="M34 51 L45 62 L67 39" pathLength={1} />
    </svg>
    <div className="burst" aria-hidden="true">
      {BURST.map((a) => (
        <i key={a} style={{ '--a': `${a}deg` } as CSSProperties} />
      ))}
    </div>
  </div>
);

export const RefuseMark = ({ label }: { readonly label: string }) => (
  <div className="refuse-mark" role="img" aria-label={label}>
    ✕
  </div>
);

export const CopyButton = ({ text, label }: { readonly text: string; readonly label?: string }) => {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" className="btn btn-sm" onClick={() => void copy()} aria-live="polite">
      {copied ? t('common.copied') : (label ?? t('common.copy'))}
    </button>
  );
};

export const CopyBox = ({ value, label, rows = 6 }: { readonly value: string; readonly label: string; readonly rows?: number }) => (
  <div className="field">
    <div className="row">
      <span className="field-label">{label}</span>
      <span className="spacer" />
      <CopyButton text={value} />
    </div>
    <textarea readOnly value={value} rows={rows} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
  </div>
);

// Stable colour per pseudonym, so the same answer is easy to spot across screens.
export const Pseudonym = ({ hex }: { readonly hex: string }) => {
  const hue = parseInt(hex.slice(0, 4), 16) % 360;
  return (
    <span className="pseudo" title={hex}>
      <i style={{ '--c': `hsl(${hue} 95% 62%)` } as CSSProperties} aria-hidden="true" />
      {hex.slice(0, 8)}…{hex.slice(-4)}
    </span>
  );
};

export const shortHex = (hex: string, head = 10, tail = 6): string => (hex.length <= head + tail + 1 ? hex : `${hex.slice(0, head)}…${hex.slice(-tail)}`);

// Circuit assert messages we can explain. Anything else is shown verbatim only.
const REASONS: readonly (readonly [RegExp, MessageKey])[] = [
  [/Invalid issuer signature/, 'reason.signature'],
  [/different person/, 'reason.sealed'],
  [/already answered/, 'reason.duplicate'],
  [/narrows a protected value/, 'reason.narrow'],
  [/sit on its grid/, 'reason.grid'],
  [/not in the current issuer set/, 'reason.issuerSet'],
  [/Policy conditions are not satisfied/, 'reason.conditions'],
  [/Credential expired/, 'reason.expired'],
  [/not valid yet/, 'reason.notYet'],
  [/bound to another holder/, 'reason.holder'],
  [/Request expired/, 'reason.requestExpired'],
  [/Unknown request/, 'reason.unknownRequest'],
  [/Issuer path does not belong/, 'reason.path'],
  [/schema does not match/, 'reason.schema'],
  [/Only the issuer can rotate/, 'reason.onlyIssuer'],
  [/Issuer is deactivated/, 'reason.deactivated'],
  [/Reference time/, 'reason.reference'],
  [/Request id already used/, 'reason.idUsed'],
];

export const reasonKey = (reason: string): MessageKey | null => REASONS.find(([re]) => re.test(reason))?.[1] ?? null;

// The circuit's own words, then what they mean.
export const CircuitReason = ({ reason }: { readonly reason: string }) => {
  const { t } = useI18n();
  const key = reasonKey(reason);
  return (
    <div className="reason">
      <code lang="en">{reason}</code>
      {key !== null && <span>{t(key)}</span>}
    </div>
  );
};

export const Loading = () => {
  const { t } = useI18n();
  return (
    <p className="muted" role="status">
      {t('common.loading')}
    </p>
  );
};
