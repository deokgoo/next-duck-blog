/**
 * fix-slug-duplicates.mjs
 *
 * 구형 슬러그('{주제}/{슬러그}') 중복 포스트 제거 스크립트
 *
 * 정리된 슬러그의 신규 포스트(status=published)와 1:1로 중복되는 구형 포스트를
 * status='deleted'로 소프트 삭제한다. (데이터 보존, 목록/사이트맵/라우팅에서 제외)
 *
 * 사용법:
 *   node scripts/fix-slug-duplicates.mjs            # dry-run: 변경 대상만 출력
 *   node scripts/fix-slug-duplicates.mjs --apply    # 실제 반영
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { config: dotenvConfig } = require('dotenv');
dotenvConfig({ path: path.join(__dirname, '../.env.local') });

const APPLY = process.argv.includes('--apply');

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  }),
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
});
const db = getFirestore(admin.app(), process.env.FIREBASE_DATABASE_ID || '(default)');

const snapshot = await db.collection('posts').get();
const posts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

const isPublished = (p) =>
  p.status ? p.status === 'published' : String(p.draft) !== 'true' && p.draft !== true;

// 정리된 슬러그 → 신규 포스트 매핑 (발행 상태, 슬러그에 '/' 없음)
const cleanPosts = new Map();
for (const p of posts) {
  const slug = String(p.slug || '').trim();
  if (slug && !slug.includes('/') && isPublished(p)) {
    cleanPosts.set(slug, p);
  }
}

const contentKey = (p) => String(p.content || '').replace(/\s+/g, ' ').trim();

let toDelete = [];
let skipped = [];

for (const p of posts) {
  const slug = String(p.slug || '').trim();
  if (!slug.includes('/')) continue;
  if (!isPublished(p)) continue; // 이미 비발행/삭제 상태는 무시

  const clean = slug.split('/').pop();
  const target = cleanPosts.get(clean);
  if (!target) {
    skipped.push({ id: p.id, slug, reason: '정리된 슬러그 포스트 없음 (단독 포스트 — 유지)' });
    continue;
  }

  const sameContent = contentKey(p) === contentKey(target);
  const legacyTr = Object.keys(p.translations || {});
  const cleanTr = Object.keys(target.translations || {});
  const trLoss = legacyTr.filter((t) => !cleanTr.includes(t));

  toDelete.push({
    legacy: p,
    clean: target,
    sameContent,
    trLoss,
  });
}

console.log(`중복 판정: ${toDelete.length}건 삭제 대상, ${skipped.length}건 유지`);
console.log('');

// 콘텐츠 불일치는 구형=구버전으로 확인됨 → 경고만. 번역 유실은 차단.
let blocked = 0;
for (const item of toDelete) {
  const { legacy, clean, sameContent, trLoss } = item;
  const flags = [];
  if (!sameContent) flags.push('콘텐츠 상이(구형=구버전, 신규본 유지)');
  if (trLoss.length > 0) {
    flags.push(`번역 유실: ${trLoss.join(',')}`);
    blocked++;
  }
  console.log(
    `[${trLoss.length > 0 ? '차단' : '진행'}] ${legacy.id} → deleted | clean=${clean.id} | ${flags.join(' ') || '동일 콘텐츠, 번역 차이 없음'}`
  );
}
console.log('');
console.log(`유지 대상 (중복 아님):`);
for (const s of skipped) {
  console.log(`  ${s.id} slug="${s.slug}" — ${s.reason}`);
}

// 구형 URL → 신규 URL 리다이렉트 매핑 생성 (next.config.js가 읽어 사용)
const redirects = toDelete.map(({ legacy, clean }) => ({
  source: `/blog/${legacy.category}/${legacy.slug}`,
  destination: `/blog/${clean.category}/${clean.slug}`,
}));
const redirectsPath = path.join(__dirname, '../data/slug-redirects.json');
fs.mkdirSync(path.dirname(redirectsPath), { recursive: true });
fs.writeFileSync(redirectsPath, JSON.stringify(redirects, null, 2) + '\n');
console.log('');
console.log(`리다이렉트 매핑 ${redirects.length}건 → data/slug-redirects.json 저장`);

if (!APPLY) {
  console.log('');
  console.log('dry-run 완료. --apply로 실제 반영.');
  process.exit(0);
}

if (blocked > 0) {
  console.error('');
  console.error(`번역 유실 ${blocked}건으로 중단했습니다. 확인 후 재실행하세요.`);
  process.exit(1);
}

const batch = db.batch();
for (const item of toDelete) {
  const ref = db.collection('posts').doc(item.legacy.id);
  batch.update(ref, {
    status: 'deleted',
    deletedAt: admin.firestore.FieldValue.serverTimestamp(),
    _cleanup: 'slug-duplicate-2026-12',
  });
}
await batch.commit();
console.log(`${toDelete.length}개 포스트를 status='deleted'로 소프트 삭제했습니다.`);