// Every word the JobProof landing page shows, in Korean and English.
// Factual sentences that still need checking carry a `// VERIFY:` comment right above them.
// No statistics, market sizes, testimonials or company logos appear anywhere on the page.
import type { Locale } from '@stateproof/core/locale';

export interface DocField {
  readonly label: string;
  readonly value: string;
  /** "need" is the one field the employer actually wants; "leak" fields travel along with it. */
  readonly kind: 'plain' | 'need' | 'leak';
}

export interface Attack {
  readonly name: string;
  readonly move: string;
  readonly verdict: string;
  readonly reason: string;
}

export interface Person {
  readonly id: 'switcher' | 'parttime' | 'recruiter';
  readonly role: string;
  readonly proves: readonly string[];
  readonly keeps: readonly string[];
  readonly provesHead: string;
  readonly keepsHead: string;
}

export interface FlowNode {
  readonly id: 'issuer' | 'device' | 'chain' | 'company';
  readonly name: string;
  readonly note: string;
}

export interface Copy {
  readonly meta: { readonly title: string };
  readonly nav: { readonly brand: string; readonly brandSub: string; readonly app: string; readonly lang: string };
  readonly hero: { readonly kicker: string; readonly title: string; readonly second: string; readonly scrollHint: string };
  readonly paper: {
    readonly title: string;
    readonly second: string;
    readonly docTitle: string;
    readonly docTag: string;
    readonly fields: readonly DocField[];
    readonly company: string;
    readonly needTag: string;
  };
  readonly seal: { readonly from: string; readonly to: string; readonly captions: readonly string[] };
  readonly question: {
    readonly asker: string;
    readonly ask: string;
    readonly yes: string;
    readonly seesHead: string;
    readonly sees: readonly { readonly label: string; readonly value: string }[];
    readonly keptHead: string;
    readonly kept: readonly string[];
  };
  readonly attacks: { readonly title: string; readonly refused: string; readonly list: readonly Attack[]; readonly climax: string };
  readonly people: { readonly title: string; readonly list: readonly Person[] };
  readonly marquee: string;
  readonly hood: {
    readonly title: string;
    readonly privateZone: string;
    readonly publicZone: string;
    readonly nodes: readonly FlowNode[];
    readonly edges: { readonly signed: string; readonly request: string; readonly proof: string; readonly result: string };
    readonly steps: readonly string[];
  };
  readonly cta: {
    readonly title: string;
    readonly start: string;
    readonly company: string;
    readonly engine: string;
    readonly github: string;
  };
}

const ko: Copy = {
  meta: { title: 'JobProof 잡프루프 · 경력은 증명하고, 연봉은 지킨다' },
  nav: { brand: 'JobProof', brandSub: '잡프루프', app: '앱 열기', lang: '언어' },
  hero: {
    kicker: '경력은 증명하고, 연봉은 지킨다.',
    title: '원본은|내 폰에.',
    second: '회사에는|조건만.',
    scrollHint: '아래로',
  },
  paper: {
    // VERIFY: scenario line. Research #16 (잡코리아 2020) says employers sometimes ask for salary documents;
    // it does not establish that the withholding receipt specifically is requested (#17).
    title: '연봉 하나|확인하려고,',
    second: '이만큼|넘긴다.',
    // Source: 소득세법 시행규칙 별지 제24호서식(1) 근로소득 원천징수영수증 (개정 2026.3.20.), docs/research/README.md #6.
    // VERIFY: that employers ask for this receipt to confirm salary is not established (research #17 "확인 실패");
    // the page only shows the form, it never states how often it is requested.
    docTitle: '근로소득 원천징수영수증',
    docTag: '예시',
    fields: [
      // VERIFY: 성명 field (not itemised in research #6; standard on the form).
      { label: '성명', value: '○ ○ ○', kind: 'plain' },
      // Source: research #6 (주민등록번호 칸).
      { label: '주민등록번호', value: '●●●●●●-●●●●●●●', kind: 'leak' },
      // Source: research #6 (주소 칸).
      { label: '주소', value: '○○시 ○○구 ○○로', kind: 'plain' },
      // VERIFY: 근무처 field (not itemised in research #6; standard on the form).
      { label: '근무처', value: '○○ 주식회사', kind: 'plain' },
      // VERIFY: 총급여 field label as printed on the form.
      { label: '총급여', value: '52,100,000', kind: 'need' },
      // Source: research #6 (부양가족 성명·주민등록번호·관계 칸).
      { label: '부양가족', value: '성명 · 주민번호 · 관계', kind: 'leak' },
      // Source: research #6 (의료비 공제 칸: 난임·미숙아 등).
      { label: '의료비 공제', value: '●,●●●,●●●', kind: 'leak' },
      // Source: research #6 (기부금 공제 칸: 종교단체·정치자금 등).
      { label: '기부금 공제', value: '●●●,●●●', kind: 'leak' },
    ],
    company: '회사',
    needTag: '필요한 건 이것 하나',
  },
  seal: {
    from: '원본',
    to: '증명',
    captions: ['원본', '흩어지고', '묶이고', '봉인된다'],
  },
  question: {
    asker: '회사의 질문',
    ask: '직전 연봉 ≥ 5,000만 원?',
    yes: 'YES',
    seesHead: '회사가 보는 것',
    sees: [
      { label: '결과', value: '통과' },
      { label: '공고별 가명', value: 'jp·a41f…9c02' },
    ],
    keptHead: '넘어가지 않은 것',
    kept: ['연봉 원값', '부양가족', '의료비 · 기부금 공제', '주민등록번호'],
  },
  attacks: {
    title: '다섯 번|뚫어 봐도.',
    refused: '거절',
    climax: '지원자만 막지 않는다. 회사도 막는다.',
    list: [
      { name: '위조', move: '연봉을 고친 증명서', verdict: '거절', reason: '발급자 서명 불일치' },
      { name: '대리 응답', move: '조건 되는 지인이 대신 증명', verdict: '거절', reason: '본인 봉인 불일치' },
      { name: '중복', move: '같은 공고에 두 번', verdict: '거절', reason: '공고별 가명 중복' },
      { name: '퇴사 후 재사용', move: '발급자가 취소한 증명서', verdict: '거절', reason: '취소된 증명서' },
      {
        name: '회사의 과잉 질문',
        move: '“연봉이 정확히 5,210만 원인가?”',
        verdict: '거절',
        reason: '값을 캐는 요청은 회로가 만들지 않는다',
      },
    ],
  },
  people: {
    title: '세 사람.',
    list: [
      {
        id: 'switcher',
        role: '경력직 이직자',
        provesHead: '증명하는 것',
        proves: ['직전 연봉 ≥ X', '직무 경력 ≥ N개월'],
        keepsHead: '지키는 것',
        keeps: ['연봉 원값', '공제 내역'],
      },
      {
        id: 'parttime',
        // 18+ applicants at the application stage only; it does not replace the documents 근로기준법 제66조 requires for minors (research #7, #22).
        role: '알바 지원하는 청년',
        provesHead: '지원 단계에서 증명',
        proves: ['만 나이 ≥ 18', '거주 시·도', '알바 경력'],
        keepsHead: '지키는 것',
        // VERIFY: the part-timer's credentials hold a date of birth and street address that stay private.
        keeps: ['생년월일', '상세 주소'],
      },
      {
        id: 'recruiter',
        role: '채용 담당자',
        provesHead: '받는 것',
        proves: ['검증된 YES', '공고별 가명'],
        keepsHead: '받지 않는 것',
        keeps: ['원본 서류', '그 밖의 전부'],
      },
    ],
  },
  marquee: '원본은 내 폰에 · 회사에는 조건만 · ',
  hood: {
    title: '안에서는|이렇게.',
    privateZone: '내 기기 안',
    publicZone: '공개',
    nodes: [
      { id: 'issuer', name: '발급자', note: '서명' },
      { id: 'device', name: '지원자 기기', note: '증명 생성' },
      { id: 'chain', name: 'Midnight', note: '검증 · 기록' },
      { id: 'company', name: '회사', note: '통과 · 가명' },
    ],
    edges: { signed: '서명한 증명서', request: '조건 요청', proof: '영지식 증명', result: '통과 · 가명' },
    steps: [
      '발급자가 서명한 증명서는 지원자 브라우저에만 저장된다.',
      '회사는 조건을 공개 요청으로 올린다.',
      '지원자 기기에서 영지식 증명을 만든다.',
      'Midnight 체인이 증명을 검증하고 “통과”와 가명만 기록한다.',
    ],
  },
  cta: {
    title: '경력은 증명하고,|연봉은 지킨다.',
    start: '지금 증명해 보기',
    company: '회사로 시작하기',
    // Research #24: no evidence of a mainnet deployment, so the line says "designed to run".
    engine: 'Midnight 위에서 동작하도록 설계된 StateProof 엔진',
    github: 'GitHub',
  },
};

const en: Copy = {
  meta: { title: 'JobProof · Prove the career. Keep the salary.' },
  nav: { brand: 'JobProof', brandSub: '잡프루프', app: 'Open app', lang: 'Language' },
  hero: {
    kicker: 'Prove the career. Keep the salary.',
    title: 'The original|stays on|your phone.',
    second: 'The company|gets the|condition.',
    scrollHint: 'Scroll',
  },
  paper: {
    // VERIFY: scenario line, see the Korean entry (research #16, #17).
    title: 'To check|one salary,',
    second: 'you hand|over all this.',
    // Source: 소득세법 시행규칙 별지 제24호서식(1) (Korean earned-income withholding receipt, rev. 2026.3.20.), research #6.
    // VERIFY: how often employers request it is not established (research #17); the page does not claim a rate.
    docTitle: 'Withholding tax receipt',
    docTag: 'Sample',
    fields: [
      // VERIFY: name field (standard on the form, not itemised in research #6).
      { label: 'Name', value: '○ ○ ○', kind: 'plain' },
      // Source: research #6.
      { label: 'Resident reg. no.', value: '●●●●●●-●●●●●●●', kind: 'leak' },
      // Source: research #6.
      { label: 'Address', value: '○○-si ○○-gu', kind: 'plain' },
      // VERIFY: employer field (standard on the form, not itemised in research #6).
      { label: 'Employer', value: '○○ Co., Ltd.', kind: 'plain' },
      // VERIFY: gross pay field label as printed on the form.
      { label: 'Gross pay', value: '52,100,000', kind: 'need' },
      // Source: research #6 (dependants' names, resident numbers, relationship).
      { label: 'Dependants', value: 'Names · IDs · relation', kind: 'leak' },
      // Source: research #6.
      { label: 'Medical deduction', value: '●,●●●,●●●', kind: 'leak' },
      // Source: research #6.
      { label: 'Donation deduction', value: '●●●,●●●', kind: 'leak' },
    ],
    company: 'Company',
    needTag: 'The one thing they need',
  },
  seal: {
    from: 'ORIGINAL',
    to: 'PROOF',
    captions: ['Original', 'Scattered', 'Bound', 'Sealed'],
  },
  question: {
    asker: 'The company asks',
    ask: 'Last salary ≥ ₩50M?',
    yes: 'YES',
    seesHead: 'What the company sees',
    sees: [
      { label: 'Result', value: 'Passed' },
      { label: 'Per-posting pseudonym', value: 'jp·a41f…9c02' },
    ],
    keptHead: 'What never left',
    kept: ['Exact salary', 'Dependants', 'Medical · donation deductions', 'Resident reg. no.'],
  },
  attacks: {
    title: 'Five ways|to cheat.',
    refused: 'Refused',
    climax: 'It stops applicants. It stops companies too.',
    list: [
      { name: 'Forgery', move: 'A certificate with the salary edited', verdict: 'Refused', reason: 'Issuer signature mismatch' },
      { name: 'Stand-in', move: 'A qualified friend proves for you', verdict: 'Refused', reason: 'Holder seal mismatch' },
      { name: 'Double entry', move: 'Twice on the same posting', verdict: 'Refused', reason: 'Per-posting pseudonym already used' },
      { name: 'Reuse after leaving', move: 'A certificate the issuer revoked', verdict: 'Refused', reason: 'Revoked certificate' },
      {
        name: 'Company over-asking',
        move: '“Is the salary exactly ₩52.1M?”',
        verdict: 'Refused',
        reason: 'The circuit will not create a request that digs for a value',
      },
    ],
  },
  people: {
    title: 'Three people.',
    list: [
      {
        id: 'switcher',
        role: 'Experienced job switcher',
        provesHead: 'Proves',
        proves: ['Last salary ≥ X', 'Role experience ≥ N months'],
        keepsHead: 'Keeps',
        keeps: ['Exact salary', 'Deductions'],
      },
      {
        id: 'parttime',
        // 18+ applicants at the application stage only; not a substitute for the documents required for minors (research #7, #22).
        role: 'Young part-time applicant',
        provesHead: 'Proves when applying',
        proves: ['Age ≥ 18', 'City / province', 'Part-time history'],
        keepsHead: 'Keeps',
        // VERIFY: the part-timer's credentials hold a date of birth and street address that stay private.
        keeps: ['Date of birth', 'Street address'],
      },
      {
        id: 'recruiter',
        role: 'Recruiter',
        provesHead: 'Gets',
        proves: ['A verified YES', 'A per-posting pseudonym'],
        keepsHead: 'Never gets',
        keeps: ['Original documents', 'Anything else'],
      },
    ],
  },
  marquee: 'The original stays on your phone · The company gets the condition · ',
  hood: {
    title: 'Under|the hood.',
    privateZone: 'On your device',
    publicZone: 'Public',
    nodes: [
      { id: 'issuer', name: 'Issuer', note: 'signs' },
      { id: 'device', name: 'Your device', note: 'makes the proof' },
      { id: 'chain', name: 'Midnight', note: 'verifies · records' },
      { id: 'company', name: 'Company', note: 'pass · pseudonym' },
    ],
    edges: { signed: 'Signed certificate', request: 'Condition request', proof: 'ZK proof', result: 'Pass · pseudonym' },
    steps: [
      'The issuer-signed certificate is stored only in your browser.',
      'The company posts its condition as a public request.',
      'Your device generates a zero-knowledge proof.',
      'The Midnight chain verifies it and records only “pass” and a pseudonym.',
    ],
  },
  cta: {
    title: 'Prove the career.|Keep the salary.',
    start: 'Try a proof now',
    company: 'Start as a company',
    // Research #24: no evidence of a mainnet deployment.
    engine: 'StateProof engine, designed to run on Midnight',
    github: 'GitHub',
  },
};

export const CONTENT: Readonly<Record<Locale, Copy>> = { ko, en };
