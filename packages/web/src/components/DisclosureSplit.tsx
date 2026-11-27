// "회사가 보는 것 / 넘어가지 않는 것": the applicant's view of one request against one credential.
// Left: exactly what a passing proof puts on chain. Right: what stays on this device.
import type { Policy } from '@stateproof/contract';
import {
  claimDisclosures,
  claimValueText,
  conditionHoldsTs,
  decodeClaimValue,
  describeCondition,
  schemaByIdBytes,
  toContractCredential,
  withUnit,
  claimUnit,
  type CredentialDocument,
} from '@stateproof/core';
import { Op } from '@stateproof/contract';
import { useI18n } from '../app/i18n';

export const DisclosureSplit = ({
  policy,
  doc,
  sealed,
  issuerName,
}: {
  readonly policy: Policy;
  readonly doc: CredentialDocument | null;
  readonly sealed: boolean;
  readonly issuerName: string | null;
}) => {
  const { t, locale } = useI18n();
  const schema = schemaByIdBytes(policy.schemaId);
  const claims = doc ? toContractCredential(doc).claims : null;
  const disclosures = claimDisclosures(policy, locale);
  const active = policy.conditions.filter((c) => c.op !== Op.ignore);
  const valueOf = (slot: number): string => {
    if (claims === null) return t('split.yourValue');
    const claim = schema.claims.find((c) => c.slot === slot)!;
    return withUnit(claimValueText(claim, decodeClaimValue(claim, claims[slot]), locale), claimUnit(claim, locale), locale);
  };
  const revealed = disclosures.find((d) => d.revealed);
  const pinned = disclosures.filter((d) => d.pinned && !d.revealed);
  const kept = disclosures.filter((d) => !d.revealed && !d.pinned);
  return (
    <div className="split">
      <section className="sees" aria-labelledby="sees-title">
        <h3 id="sees-title">
          <span className="pill" data-tone="info">
            {t('split.sees.tag')}
          </span>
          {t('split.sees.title')}
        </h3>
        <ul>
          {active.map((c, i) => {
            const ok = claims === null ? null : conditionHoldsTs(claims, c);
            return (
              <li key={i}>
                <span>{describeCondition(schema, c, locale)}</span>
                <span className={ok === false ? 'no' : 'yes'}>{ok === false ? t('split.unmet') : t('split.met')}</span>
              </li>
            );
          })}
          {revealed && (
            <li>
              <span>{t('split.revealed', { label: revealed.label })}</span>
              <span>{valueOf(revealed.claim.slot)}</span>
            </li>
          )}
          {pinned.map((d) => (
            <li key={d.claim.key}>
              <span>{t('split.pinned', { label: d.label })}</span>
              <span>{valueOf(d.claim.slot)}</span>
            </li>
          ))}
          <li>
            <span>{t('split.pseudonym')}</span>
            <span className="mono">{t('split.pseudonymValue')}</span>
          </li>
          {sealed && (
            <li>
              <span>{t('split.sealedMatch')}</span>
              <span className="yes">{t('split.met')}</span>
            </li>
          )}
        </ul>
      </section>
      <section className="keeps" aria-labelledby="keeps-title">
        <h3 id="keeps-title">
          <span className="pill" data-tone="private">
            {t('split.keeps.tag')}
          </span>
          {t('split.keeps.title')}
        </h3>
        <ul>
          {kept.map((d) => (
            <li key={d.claim.key}>
              <span>{d.label}</span>
              <span>{valueOf(d.claim.slot)}</span>
            </li>
          ))}
          <li>
            <span>{t('split.nameBirth')}</span>
            <span>{sealed ? t('split.nameBirthSealed') : t('split.notSent')}</span>
          </li>
          <li>
            <span>{t('split.issuer')}</span>
            <span>{issuerName ?? t('split.notSent')}</span>
          </li>
          <li>
            <span>{t('split.secret')}</span>
            <span>{t('split.notSent')}</span>
          </li>
          <li>
            <span>{t('split.file')}</span>
            <span>{t('split.notSent')}</span>
          </li>
        </ul>
      </section>
    </div>
  );
};
