/**
 * send-broadcast.mjs
 *
 * 새 글이 발행되면 Buttondown 활성 구독자(type=regular) 전원에게
 * Resend로 알림 이메일을 발송하는 스크립트.
 *
 * 사용법:
 *   node scripts/send-broadcast.mjs --dry-run   # 대상자·새 글 목록만 출력 (발송 없음)
 *   node scripts/send-broadcast.mjs             # 실제 발송 (마지막 발송 이후의 새 글만)
 *   node scripts/send-broadcast.mjs --all       # 상태와 무관하게 발행된 전체 글 발송 (최초 브로드캐스트용)
 *   node scripts/send-broadcast.mjs --limit 3   # 새 글 중 최신 3개만 발송 (최초 브로드캐스트 때 전체 발송 방지)
 *   node scripts/send-broadcast.mjs --intro "인사말"  # 본문 상단에 따뜻한 인사말 추가 (선택)
 *   node scripts/send-broadcast.mjs --to a@b.com,c@d.com  # 특정 수신자에게만 발송 (구독자가 아니어도 가능)
 *
 * 동작:
 *   - Firestore 'posts' 컬렉션에서 status=published 인 글을 조회한다.
 *   - .snapshots/broadcast-state.json 에 기준선(baselineSlugs)과 구독자별 발송 이력(sentBySubscriber)을
 *     기록해 중복 발송을 막는다. 일부 수신자에게만 보내도 나머지의 발송 권리는 유지된다.
 *   - 상태 파일이 없는 최초 실행에서는 발송 없이 현재 글들을 기준선(baseline)으로 등록한다.
 *     (기존 글까지 지금 보내려면 --all 사용)
 *
 * 전제 조건 (.env.local):
 *   - BUTTONDOWN_API_KEY : 구독자 목록 조회용
 *   - RESEND_API_KEY     : 이메일 발송용
 *   - EMAIL_FROM         : 발신 주소 (예: Duck Blog <news@duckblog.dev>)
 *   - FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY : Firestore 조회용
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// .env.local 로드
const { config: dotenvConfig } = require('dotenv');
dotenvConfig({ path: path.join(__dirname, '../.env.local') });

const { renderBroadcastEmail } = await import('../lib/email-templates.mjs');
const { buildUnsubscribeUrl, unsubscribeSecretFromEnv } = await import(
  '../lib/unsubscribe-token.mjs'
);

const DRY_RUN = process.argv.includes('--dry-run');
const SEND_ALL = process.argv.includes('--all');

// --limit N : 새 글 중 최신 N개만 발송 (최초 브로드캐스트 때 전체 발송 방지용)
const LIMIT_IDX = process.argv.indexOf('--limit');
const LIMIT =
  LIMIT_IDX !== -1 && process.argv[LIMIT_IDX + 1]
    ? parseInt(process.argv[LIMIT_IDX + 1], 10)
    : null;

// --intro "메시지" : 본문 상단에 넣을 따뜻한 인사말 (선택)
const INTRO_IDX = process.argv.indexOf('--intro');
const INTRO = INTRO_IDX !== -1 && process.argv[INTRO_IDX + 1] ? process.argv[INTRO_IDX + 1] : null;

// --to "a@b.com,c@d.com" : 특정 수신자에게만 발송 (Buttondown 구독자가 아니어도 가능)
const TO_IDX = process.argv.indexOf('--to');
const TO_LIST =
  TO_IDX !== -1 && process.argv[TO_IDX + 1]
    ? process.argv[TO_IDX + 1]
        .split(',')
        .map((e) => e.trim())
        .filter(Boolean)
    : null;

const STATE_PATH = path.join(__dirname, '../.snapshots/broadcast-state.json');

const BUTTONDOWN_API_KEY = process.env.BUTTONDOWN_API_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://duckblog.dev';
const SITE_TITLE = 'Duck Blog';
// 수신거부 링크는 수신자별 서명 토큰을 담는다 (이메일만으로는 해지 불가)
const UNSUBSCRIBE_SECRET = unsubscribeSecretFromEnv();

if (!BUTTONDOWN_API_KEY) {
  console.error('오류: BUTTONDOWN_API_KEY가 .env.local에 없습니다.');
  process.exit(1);
}
if (!RESEND_API_KEY) {
  console.error('오류: RESEND_API_KEY가 .env.local에 없습니다.');
  process.exit(1);
}
if (!EMAIL_FROM) {
  console.error('오류: EMAIL_FROM이 .env.local에 없습니다.');
  process.exit(1);
}

// ── Firebase 초기화 (posts-snapshot.mjs와 동일 패턴) ─────────────────────────
function getDb() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    console.error('오류: Firebase 환경변수가 없습니다. .env.local을 확인하세요.');
    process.exit(1);
  }

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
    });
  }

  const databaseId = process.env.FIREBASE_DATABASE_ID || '(default)';
  return getFirestore(admin.app(), databaseId);
}

// ── 1. Firestore에서 발행된 글 조회 ──────────────────────────────────────────
async function fetchPublishedPosts() {
  const db = getDb();
  const snapshot = await db.collection('posts').where('status', '==', 'published').get();
  const posts = snapshot.docs.map((doc) => doc.data());
  // 최신 순 정렬
  posts.sort((a, b) => ((a.date || '') > (b.date || '') ? -1 : 1));
  return posts;
}

// ── 2. Buttondown 활성 구독자 조회 ───────────────────────────────────────────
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

// ── 3. 발송 이력 상태 관리 ───────────────────────────────────────────────────
function loadState() {
  if (!existsSync(STATE_PATH)) return null;
  try {
    const raw = JSON.parse(readFileSync(STATE_PATH, 'utf-8'));
    // 구버전 형식(sentSlugs)을 신버전 형식(baselineSlugs + sentBySubscriber)으로 마이그레이션
    if (raw.sentSlugs && !raw.baselineSlugs) {
      return {
        baselineSlugs: raw.sentSlugs,
        sentBySubscriber: {},
        lastSentAt: raw.lastSentAt || null,
      };
    }
    return raw;
  } catch {
    return null;
  }
}

function saveState(state) {
  const dir = path.dirname(STATE_PATH);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n');
}

// ── 4. Resend 발송 ───────────────────────────────────────────────────────────
async function sendBroadcast(toEmail, subject, html) {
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
const allPosts = await fetchPublishedPosts();
const state = loadState();
const isFirstRun = !state;

// 수신자: --to 가 우선(구독자가 아니어도 발송 가능), 없으면 활성 구독자 전원
let targets;
if (TO_LIST) {
  targets = TO_LIST.map((email) => ({ email_address: email }));
} else {
  targets = await fetchActiveSubscribers();
}

// 최초 실행 + --all 없음: 발송 없이 기준선만 생성
if (isFirstRun && !SEND_ALL) {
  if (DRY_RUN) {
    console.log(
      `[dry-run] 기준선 생성 예정: 기존 발행 글 ${allPosts.length}개를 발송 이력으로 등록 (발송 없음).`
    );
  } else {
    saveState({
      baselineSlugs: allPosts.map((p) => p.slug),
      sentBySubscriber: {},
      lastSentAt: new Date().toISOString(),
    });
    console.log(`기준선 생성 완료: 기존 발행 글 ${allPosts.length}개를 발송 이력으로 등록했습니다 (발송 없음).`);
  }
  console.log('이제부터 올라오는 새 글이 발송됩니다. 기존 글까지 지금 보내려면 --all 을 사용하세요.');
  process.exit(0);
}

// 구독자별 발송 대상 글: 기준선 + 이미 그 구독자에게 보낸 글을 제외
function postsFor(email) {
  const ownSent = new Set(state?.sentBySubscriber?.[email] || []);
  const known = new Set([...(state?.baselineSlugs || []), ...ownSent]);
  let posts = SEND_ALL
    ? allPosts.filter((p) => !ownSent.has(p.slug))
    : allPosts.filter((p) => !known.has(p.slug));
  if (LIMIT && posts.length > LIMIT) posts = posts.slice(0, LIMIT);
  return posts;
}

const plan = targets
  .map((s) => ({ email: s.email_address, posts: postsFor(s.email_address) }))
  .filter((entry) => entry.posts.length > 0);

if (plan.length === 0) {
  console.log('새 글이 없습니다. 발송할 내용이 없습니다.');
  process.exit(0);
}

console.log(`수신자 ${targets.length}명 중 발송 대상 ${plan.length}명.`);

if (DRY_RUN) {
  console.log('\n[dry-run] 발송 계획 (실제 발송 없음):');
  for (const entry of plan) {
    console.log(`  - ${entry.email} (글 ${entry.posts.length}개)`);
    for (const p of entry.posts) {
      console.log(`      [${(p.date || '').slice(0, 10)}] ${p.title}`);
    }
  }
  for (const s of targets) {
    if (!plan.some((e) => e.email === s.email_address)) {
      console.log(`  - ${s.email_address} (건너뜀: 새 글 없음)`);
    }
  }
  console.log(`\n발신 주소: ${EMAIL_FROM}`);
  process.exit(0);
}

let sent = 0;
let failed = 0;
const newSentBySubscriber = { ...(state?.sentBySubscriber || {}) };

for (const entry of plan) {
  const { subject, html } = renderBroadcastEmail({
    posts: entry.posts.map((p) => ({
      title: p.title,
      summary: p.summary,
      slug: p.slug,
      category: p.category,
      date: p.date,
    })),
    siteUrl: SITE_URL,
    siteTitle: SITE_TITLE,
    unsubscribeUrl: buildUnsubscribeUrl(SITE_URL, entry.email, UNSUBSCRIBE_SECRET),
    intro: INTRO,
  });

  try {
    const result = await sendBroadcast(entry.email, subject, html);
    console.log(`발송 완료: ${entry.email} (id: ${result.id}, 글 ${entry.posts.length}개)`);
    sent += 1;
    newSentBySubscriber[entry.email] = [
      ...(newSentBySubscriber[entry.email] || []),
      ...entry.posts.map((p) => p.slug),
    ];
  } catch (error) {
    console.error(`발송 실패: ${entry.email} — ${error.message}`);
    failed += 1;
  }
}

// 발송 결과가 있을 때만 상태를 갱신 (전부 실패하면 재시도할 수 있도록 유지)
if (sent > 0) {
  // --all 모드: 발행된 전체 글을 기준선으로 등록 (오래된 글이 다음 일반 실행에 재발송되는 것 방지)
  const baselineSlugs = SEND_ALL
    ? [...new Set([...(state?.baselineSlugs || []), ...allPosts.map((p) => p.slug)])]
    : state?.baselineSlugs || [];
  saveState({
    baselineSlugs,
    sentBySubscriber: newSentBySubscriber,
    lastSentAt: new Date().toISOString(),
  });
  console.log('\n상태 갱신: 구독자별 발송 이력을 기록했습니다.');
} else {
  console.log('\n모든 발송이 실패했습니다. 상태는 갱신하지 않았으니 다시 실행하세요.');
}

console.log(`\n결과: 성공 ${sent}건, 실패 ${failed}건`);