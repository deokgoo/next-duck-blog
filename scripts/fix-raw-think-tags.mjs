/**
 * fix-raw-think-tags.mjs
 *
 * 코드 펜스(```...```) 밖의 원시  태그를 인라인 코드로 감싼다.
 * - fenced code block 내부는 그대로 보존
 * - 양쪽에 모두 백틱이 있는 태그(=이미 이스케이프됨)는 스킵
 * - 한쪽에만 백틱이 있는 태그는 짝쪽 백틱을 보완해 인라인 코드 스팬을 닫는다
 *   (예: "after `` closes" → "after `` closes")
 * - 인라인 코드 스팬 추적을 하지 않는다: 미결 백틱으로 인한 오판을 방지한다.
 *
 * 사용법:
 *   node scripts/fix-raw-think-tags.mjs            # dry-run: 변경 대상만 출력
 *   node scripts/fix-raw-think-tags.mjs --apply    # 실제 반영
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';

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

function escapeRawThinkTags(text) {
  if (typeof text !== 'string') return { text, changed: 0 };
  // fenced code block 구간만 마스킹하여 태그 치환 대상에서 제외
  const fenceMask = [];
  let out = text.replace(/```[\s\S]*?```/g, (m) => {
    fenceMask.push(m);
    return `\u0000FENCE${fenceMask.length - 1}\u0000`;
  });

  let changed = 0;
  out = out.replace(/<\/?think\b[^>]*>/gi, (tag, offset) => {
    const prev = out[offset - 1];
    const next = out[offset + tag.length];
    if (prev === '`' && next === '`') return tag; // 이미 양쪽 백틱으로 이스케이프됨
    changed += 1;
    if (prev === '`') return tag + '`'; // 여는 백틱만 있음 → 닫는 백틱 보완
    if (next === '`') return '`' + tag; // 닫는 백틱만 있음 → 여는 백틱 보완
    return '`' + tag + '`';
  });

  // 마스킹 복원
  out = out.replace(/\u0000FENCE(\d+)\u0000/g, (_, i) => fenceMask[Number(i)]);
  return { text: out, changed };
}

const snapshot = await db.collection('posts').get();
let applied = 0;
for (const d of snapshot.docs) {
  const post = d.data();
  if (post.status === 'deleted') continue;

  const updates = {};
  for (const locale of ['en', 'jp']) {
    const t = post.translations?.[locale];
    if (!t?.content) continue;
    const { text, changed } = escapeRawThinkTags(t.content);
    if (changed > 0) {
      updates[`translations.${locale}.content`] = text;
      updates[`translations.${locale}._cleanup`] = 'raw-think-tag-escape-2026-12';
      console.log(`[${d.id}] slug=${post.slug} locale=${locale}: ${changed}개 태그 이스케이프`);
    }
  }

  if (Object.keys(updates).length === 0) continue;
  if (APPLY) {
    await d.ref.update(updates);
    applied += 1;
  }
}

console.log(APPLY ? `\n적용 완료: ${applied}개 문서` : '\ndry-run 완료 (--apply로 반영)');
process.exit(0);