/**
 * check-slug-duplicates.mjs
 *
 * 슬러그 중복 실태 조회 (읽기 전용)
 * 슬러그에 '/'가 포함된 포스트와 정리된 슬러그를 가진 포스트의 매칭 관계를 출력한다.
 *
 * 사용법: node scripts/check-slug-duplicates.mjs
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';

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

const snapshot = await db.collection('posts').get();
const posts = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

const isPublished = (p) =>
  p.status ? p.status === 'published' : String(p.draft) !== 'true' && p.draft !== true;

const bySlug = new Map();
for (const p of posts) {
  const slug = String(p.slug || '').trim();
  if (!bySlug.has(slug)) bySlug.set(slug, []);
  bySlug.get(slug).push(p);
}

const published = posts.filter(isPublished);
const nested = published.filter((p) => String(p.slug || '').includes('/'));

console.log(`총 포스트: ${posts.length}, 발행: ${published.length}, 슬러그에 '/' 포함(발행): ${nested.length}`);
console.log('');

for (const p of nested) {
  const slug = String(p.slug).trim();
  const clean = slug.split('/').pop();
  const cleanPost = bySlug.get(clean)?.[0];
  const cat = p.category || 'dev';
  console.log(`docId=${p.id}`);
  console.log(`  slug="${slug}" category="${cat}" status=${p.status ?? '(none)'} date=${p.date}`);
  console.log(`  URL: /blog/${cat}/${slug}`);
  if (cleanPost) {
    console.log(
      `  → 정리된 슬러그 포스트 존재: docId=${cleanPost.id} slug="${cleanPost.slug}" category="${cleanPost.category || 'dev'}" status=${cleanPost.status ?? '(none)'} date=${cleanPost.date}`
    );
    console.log(`  → 정리된 URL: /blog/${cleanPost.category || 'dev'}/${clean}`);
  } else {
    console.log(`  → 정리된 슬러그("${clean}") 포스트 없음`);
  }
  console.log('');
}

// 같은 슬러그가 두 개 이상인 경우 (문서 중복)
console.log('=== 동일 slug 문서 중복 ===');
for (const [slug, list] of bySlug) {
  if (list.length > 1) {
    console.log(`slug="${slug}": ${list.map((p) => `${p.id}(${p.status ?? 'none'})`).join(', ')}`);
  }
}