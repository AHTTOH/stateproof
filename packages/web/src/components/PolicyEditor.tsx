// Condition rows for the company's request. Protected claims (salary, birth date) only offer
// range operators, and salary thresholds move in grid steps.
import {
  MAX_CONDITIONS,
  SET_SIZE,
  claimLabel,
  claimUnit,
  claimValueText,
  getSchema,
  latestBirthDateForAge,
  operatorByName,
  operatorLabel,
  operatorsForClaim,
  type ClaimDefinition,
  type OperatorName,
} from '@stateproof/core';
import { useI18n } from '../app/i18n';
import { blankCondition, type Draft, type DraftCondition, type MeterReading } from '../state/policyDraft';

const TODAY = new Date().toISOString().slice(0, 10);

const Stepper = ({ value, step, onChange, label }: { readonly value: string; readonly step: number; readonly onChange: (v: string) => void; readonly label: string }) => {
  const { t } = useI18n();
  const n = Number(value);
  const bump = (dir: 1 | -1) => {
    const base = Number.isFinite(n) && value !== '' ? n : 0;
    const snapped = dir === 1 ? Math.floor(base / step) * step + step : Math.ceil(base / step) * step - step;
    onChange(String(Math.max(0, snapped)));
  };
  return (
    <div className="stepper">
      <button type="button" onClick={() => bump(-1)} aria-label={t('policy.stepDown', { step: step.toLocaleString() })}>
        −
      </button>
      <input type="number" inputMode="numeric" min={0} step={step} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />
      <button type="button" onClick={() => bump(1)} aria-label={t('policy.stepUp', { step: step.toLocaleString() })}>
        +
      </button>
    </div>
  );
};

const ValueInput = ({
  claim,
  value,
  onChange,
  label,
}: {
  readonly claim: ClaimDefinition;
  readonly value: string;
  readonly onChange: (v: string) => void;
  readonly label: string;
}) => {
  const { t, locale } = useI18n();
  if (claim.type === 'enum') {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{t('policy.choose')}</option>
        {Object.keys(claim.codes ?? {}).map((code) => (
          <option key={code} value={code}>
            {claimValueText(claim, code, locale)}
          </option>
        ))}
      </select>
    );
  }
  if (claim.type === 'date') return <input type="date" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />;
  if (claim.sensitive) return <Stepper value={value} step={claim.sensitive.step} onChange={onChange} label={label} />;
  return <input type="number" inputMode="numeric" min={0} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />;
};

export const PolicyEditor = ({
  draft,
  onChange,
  readings,
}: {
  readonly draft: Draft;
  readonly onChange: (d: Draft) => void;
  readonly readings: readonly MeterReading[];
}) => {
  const { t, locale } = useI18n();
  const schema = getSchema(draft.schema);
  const update = (id: string, patch: Partial<DraftCondition>) =>
    onChange({ ...draft, conditions: draft.conditions.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const remove = (id: string) => onChange({ ...draft, conditions: draft.conditions.filter((c) => c.id !== id) });
  const add = () => onChange({ ...draft, conditions: [...draft.conditions, blankCondition(schema.claims[0])] });
  const blockedSlots = new Set(readings.filter((r) => r.state === 'blocked').map((r) => r.claim.slot));

  return (
    <div className="stack">
      {draft.conditions.map((c, index) => {
        const claim = schema.claims.find((cl) => cl.key === c.claim) ?? schema.claims[0];
        const def = operatorByName(c.op);
        const unit = claimUnit(claim, locale);
        const rowLabel = t('policy.row', { n: index + 1 });
        return (
          <div key={c.id} className="cond-row" data-protected={claim.sensitive !== undefined} data-blocked={blockedSlots.has(claim.slot)} role="group" aria-label={rowLabel}>
            <label className="field">
              <span>{t('policy.claim')}</span>
              <select
                value={claim.key}
                onChange={(e) => {
                  const next = schema.claims.find((cl) => cl.key === e.target.value)!;
                  update(c.id, { claim: next.key, op: next.operators[0], value: '', value2: '', values: [] });
                }}
              >
                {schema.claims.map((cl) => (
                  <option key={cl.key} value={cl.key}>
                    {claimLabel(cl, locale)}
                    {cl.sensitive ? ` (${t('policy.protected')})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{t('policy.op')}</span>
              <select value={c.op} onChange={(e) => update(c.id, { op: e.target.value as OperatorName, value2: '', values: [] })}>
                {operatorsForClaim(claim).map((o) => (
                  <option key={o.name} value={o.name}>
                    {operatorLabel(o, locale)}
                  </option>
                ))}
              </select>
            </label>
            <div className="field cond-value">
              <span>
                {t('policy.value')}
                {unit ? ` (${unit})` : ''}
              </span>
              {def.arity === 'set' ? (
                <div className="check-row">
                  {Object.keys(claim.codes ?? {}).map((code) => {
                    const on = c.values.includes(code);
                    return (
                      <label key={code} className="chip-check">
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={!on && c.values.length >= SET_SIZE}
                          onChange={() => update(c.id, { values: on ? c.values.filter((v) => v !== code) : [...c.values, code] })}
                        />
                        <span>{claimValueText(claim, code, locale)}</span>
                      </label>
                    );
                  })}
                </div>
              ) : def.arity === 'two' ? (
                <div className="grid-2" style={{ gap: 'var(--s-2)' }}>
                  <ValueInput claim={claim} value={c.value} onChange={(v) => update(c.id, { value: v })} label={t('policy.from')} />
                  <ValueInput claim={claim} value={c.value2} onChange={(v) => update(c.id, { value2: v })} label={t('policy.to')} />
                </div>
              ) : (
                <ValueInput claim={claim} value={c.value} onChange={(v) => update(c.id, { value: v })} label={rowLabel} />
              )}
              {claim.key === 'birthDate' && (
                <div className="presets" style={{ marginTop: 6 }}>
                  {[18, 19].map((age) => (
                    <button key={age} type="button" className="btn btn-sm btn-ghost" onClick={() => update(c.id, { op: 'lte', value: latestBirthDateForAge(TODAY, age) })}>
                      {t('policy.ageAtLeast', { age })}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="icon-btn" onClick={() => remove(c.id)} aria-label={t('policy.remove', { n: index + 1 })}>
              ×
            </button>
          </div>
        );
      })}
      <div className="row">
        <button type="button" className="btn btn-sm" onClick={add} disabled={draft.conditions.length >= MAX_CONDITIONS}>
          {t('policy.add')}
        </button>
        <span className="xs muted">{t('policy.max', { n: MAX_CONDITIONS })}</span>
      </div>
      <label className="field">
        <span>{t('policy.reveal')}</span>
        <select value={draft.reveal ?? ''} onChange={(e) => onChange({ ...draft, reveal: e.target.value === '' ? null : e.target.value })}>
          <option value="">{t('policy.revealNone')}</option>
          {schema.claims.map((cl) => (
            <option key={cl.key} value={cl.key}>
              {claimLabel(cl, locale)}
              {cl.sensitive ? ` (${t('policy.protected')})` : ''}
            </option>
          ))}
        </select>
        <small>{t('policy.revealHelp')}</small>
      </label>
    </div>
  );
};
