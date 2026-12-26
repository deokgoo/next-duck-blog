/**
 * send-welcome-existing.mjs
 *
 * 기존 Buttondown 활성 구독자(type=regular)에게 웰컴 이메일을 일회성 발송하는 스크립트
 *
 * 사용법:
 *   node scripts/send-welcome-existing.mjs --dry-run   # 대상자 목록만 출력 (발송 없음)
 *   node scripts/send-welcome-existing.mjs             # 실제 발송
 *
 * 전제 조건 (.env.local):
 *   - BUTTONDOWN_API_KEY : 구독자 목록 조회용
 *   - RESEND_API_KEY     : 이메일 발송용
 *   - EMAIL_FROM         : 발신 주소 (선택, 기본값 onboarding@resend.dev — Resend 테스트 모드)
 *
 * 주의: Resend 도메인 미인증 상태에서는 onboarding@resend.dev 로
 *       Resend 계정 소유자 이메일로만 발송된다.
 */

import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// .env.local 로드
const { config: dotenvConfig } = require('dotenv');
dotenvConfig({ path: path.join(__dirname, '../.env.local') });

const { renderWelcomeEmail } = await import('../lib/email-templates.mjs');
const { buildUnsubscribeUrl, unsubscribeSecretFromEnv } = await import(
  '../lib/unsubscribe-token.mjs'
);

const DRY_RUN = process.argv.includes('--dry-run');

const BUTTONDOWN_API_KEY = process.env.BUTTONDOWN_API_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || 'onboarding@resend.dev';
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://duckblog.dev';

if (!BUTTONDOWN_API_KEY) {
  console.error('오류: BUTTONDOWN_API_KEY가 .env.local에 없습니다.');
  process.exit(1);
}
if (!RESEND_API_KEY) {
  console.error('오류: RESEND_API_KEY가 .env.local에 없습니다.');
  process.exit(1);
}

// ── 1. Buttondown 활성 구독자 조회 ──────────────────────────────────────────
async function fetchActiveSubscribers() {
  const subscribers = [];
  let url = 'https://api.buttondown.email/v1/subscribers?type=regular';

  while (url) {
    const res = await fetch(url, {
      headers: { Authorization: `Token ${BUTTONDOWN_API_KEY}` },
    });
    if (!res.ok) {
      throw new Error(`Buttondown 구독자 조회 실패: ${res.status} ${await res.text()}`);
    }
    const data = await res.json();
    subscribers.push(...data.results);
    url = data.next; // 페이지네이션
  }

  return subscribers;
}

// ── 2. Resend로 웰컴 이메일 발송 ────────────────────────────────────────────
async function sendWelcome(toEmail, subject, html) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: EMAIL_FROM, to: toEmail, subject, html }),
  });

  if (!res.ok) {
    throw new Error(`Resend 발송 실패: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

// ── 실행 ─────────────────────────────────────────────────────────────────────
// 수신거부 링크가 수신자별 서명 토큰을 담으므로 렌더링도 구독자별로 한다
const UNSUBSCRIBE_SECRET = unsubscribeSecretFromEnv();
function renderFor(email) {
  return renderWelcomeEmail({
    siteUrl: SITE_URL,
    siteTitle: 'Duck Blog',
    description:
      '대규모 웹 시스템 아키텍처, 로컬 AI 최적화, 그리고 실전 엔지니어링 경험을 기록하는 시니어 프로덕트 엔지니어의 테크 블로그입니다.',
    contactEmail: 'kkddgg1001@gmail.com',
    unsubscribeUrl: UNSUBSCRIBE_SECRET
      ? buildUnsubscribeUrl(SITE_URL, email, UNSUBSCRIBE_SECRET)
      : undefined,
  });
}
const { subject } = renderFor('preview@example.com');

const subscribers = await fetchActiveSubscribers();
console.log(`활성 구독자 ${subscribers.length}명 조회 완료.`);

if (DRY_RUN) {
  console.log('\n[dry-run] 아래 대상자에게 발송 예정 (실제 발송 없음):');
  for (const s of subscribers) {
    console.log(`  - ${s.email_address} (구독일: ${s.created?.slice(0, 10) ?? '알 수 없음'})`);
  }
  console.log(`\n발신 주소: ${EMAIL_FROM}`);
  console.log(`제목: ${subject}`);
  process.exit(0);
}

let sent = 0;
let failed = 0;
for (const s of subscribers) {
  try {
    const { subject: mailSubject, html } = renderFor(s.email_address);
    const result = await sendWelcome(s.email_address, mailSubject, html);
    console.log(`발송 완료: ${s.email_address} (id: ${result.id})`);
    sent += 1;
  } catch (error) {
    console.error(`발송 실패: ${s.email_address} — ${error.message}`);
    failed += 1;
  }
}

console.log(`\n결과: 성공 ${sent}건, 실패 ${failed}건`);
