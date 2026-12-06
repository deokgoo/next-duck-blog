/**
 * check-raw-think-tags.mjs
 *
 * 번역/본문 콘텐츠에 코드 블록·인라인 코드 밖으로 새어 나온
 * 원시  태그를 찾아 출력한다. (MDX 컴파일 실패 원인)
 *
 * 사용법:
 *   node scripts/check-raw-think-tags.mjs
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

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  }),
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
});
const db = getFirestore(admin.app(), process.env.FIREBASE_DATABASE_ID || '(default)');

// 코드 펜스(```...```)와 인라인 코드(`...`) 구간을 제거한 잔여 텍스트에서 태그 탐색
function findRawTags(text) {
  if (typeof text !== 'string') return [];
  const stripped = text
    .replace(/```[\s\S]*?```/g, '') // fenced code blocks
    .replace(/`[^`\n]*`/g, ''); // inline code spans
  const hits = [];
  const re = /<\/?think\b[^>]*>/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    hits.push({ match: m[0], index: m.index });
  }
  return hits;
}

const snapshot = await db.collection('posts').get();
let total = 0;
for (const d of snapshot.docs) {
  const post = d.data();
  if (post.status === 'deleted') continue;
  const targets = [
    ['ko', post.content],
    ['en', post.translations?.en?.content],
    ['jp', post.translations?.jp?.content],
  ];
  for (const [locale, content] of targets) {
    const hits = findRawTags(content);
    if (hits.length === 0) continue;
    total += hits.length;
    console.log(`[${post.id}] slug=${post.slug} locale=${locale} status=${post.status}`);
    for (const h of hits) {
      console.log(`  ${h.match} @ offset ${h.index}`);
    }
  }
}
console.log(`\ntotal raw think tags outside code: ${total}`);
process.exit(0);