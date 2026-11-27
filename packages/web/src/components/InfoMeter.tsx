// 정보량 미터: how far a request narrows one protected value, live, against the on-chain rule.
// The lit band is every value a passing applicant could still have; the gauge below fills as
// the band shrinks and turns red where createRequest would refuse.
import type { CSSProperties } from 'react';
import { claimLabel, claimUnit, daysToDate, withUnit, MAX_CLAIM_VALUE } from '@stateproof/core';
import { useI18n } from '../app/i18n';
import type { MessageKey } from '../app/messages';
import type { MeterReading } from '../state/policyDraft';

const pct = (v: bigint, lo: bigint, hi: bigint): number => (Number(v - lo) / Number(hi - lo)) * 100;

const STATE_KEY: Readonly<Record<MeterReading['state'], MessageKey>> = {
  idle: 'meter.state.idle',
  ok: 'meter.state.ok',
  warn: 'meter.state.warn',
  blocked: 'meter.state.blocked',
};

const VERDICT_KEY: Readonly<Record<Exclude<MeterReading['verdict'], 'ok'>, MessageKey>> = {
  exact: 'meter.why.exact',
  revealed: 'meter.why.revealed',
  tooNarrow: 'meter.why.tooNarrow',
  offGrid: 'meter.why.offGrid',
};

export const InfoMeter = ({ reading }: { readonly reading: MeterReading }) => {
  const { t, locale } = useI18n();
  const { claim } = reading;
  const unit = claimUnit(claim, locale);
  const show = (v: bigint): string =>
    claim.type === 'date' ? daysToDate(v) : withUnit(Number(v).toLocaleString(locale === 'ko' ? 'ko-KR' : 'en-US'), unit, locale);
  const label = claimLabel(claim, locale);
  const { domainLo, domainHi } = reading;
  const empty = reading.hi < reading.lo;
  const lo = reading.lo < domainLo ? domainLo : reading.lo > domainHi ? domainHi : reading.lo;
  const hi = reading.hi > domainHi ? domainHi : reading.hi < domainLo ? domainLo : reading.hi;
  const left = pct(lo, domainLo, domainHi);
  const width = Math.max(0, pct(hi, domainLo, domainHi) - left);
  const cell = (Number(reading.tick) / Number(domainHi - domainLo)) * 100;
  const openHigh = reading.hi === MAX_CLAIM_VALUE;
  const says = !reading.constrained
    ? t('meter.says.none', { label })
    : reading.verdict === 'exact' || empty
      ? t('meter.says.exact', { label })
      : reading.verdict === 'revealed'
        ? t('meter.says.revealed', { label })
        : openHigh
          ? t('meter.says.atLeast', { label, lo: show(reading.lo) })
          : reading.lo === 0n
            ? t('meter.says.atMost', { label, hi: show(reading.hi) })
            : t('meter.says.between', { label, lo: show(reading.lo), hi: show(reading.hi) });
  const minWidthText = claim.type === 'date' ? t('meter.days', { n: Number(reading.minWidth) }) : show(reading.minWidth);
  return (
    <div className="meter" data-state={reading.state} role="group" aria-label={t('meter.aria', { label })}>
      <div className="meter-head">
        <h4>{label}</h4>
        <span className="pill" data-tone={reading.state === 'blocked' ? 'bad' : reading.state === 'warn' ? 'warn' : reading.state === 'ok' ? 'ok' : undefined}>
          {t(STATE_KEY[reading.state])}
        </span>
      </div>
      <div className="meter-track" style={{ '--cell': `${cell}%` } as CSSProperties} aria-hidden="true">
        {reading.constrained && !empty ? (
          <div className="meter-range" style={{ left: `${left}%`, width: `${width}%` }} />
        ) : reading.constrained ? (
          <div className="meter-range" style={{ left: `${left}%`, width: '0%' }} />
        ) : (
          <div className="meter-empty">{t('meter.unasked')}</div>
        )}
      </div>
      <div className="meter-axis" aria-hidden="true">
        <span>{show(domainLo)}</span>
        <span>{show(domainHi)}</span>
      </div>
      <div className="gauge">
        <span>{t('meter.narrowing')}</span>
        <div className="gauge-bar" aria-hidden="true">
          <i style={{ width: `${reading.narrowing * 100}%`, '--full': `${reading.narrowing > 0 ? 100 / reading.narrowing : 100}%` } as CSSProperties} />
          <b style={{ left: `calc(${reading.limit * 100}% - 1px)` }} title={t('meter.limit')} />
        </div>
      </div>
      <p className="meter-says" aria-live="polite">
        <strong>{says}</strong>
      </p>
      <p className="xs muted" style={{ margin: '4px 0 0' }}>
        {reading.verdict !== 'ok'
          ? t(VERDICT_KEY[reading.verdict], { width: minWidthText, step: claim.type === 'date' ? t('meter.days', { n: Number(reading.step) }) : show(reading.step) })
          : claim.type === 'date'
            ? t('meter.rule.date', { width: minWidthText })
            : t('meter.rule.grid', { width: minWidthText, step: show(reading.step) })}
      </p>
    </div>
  );
};
