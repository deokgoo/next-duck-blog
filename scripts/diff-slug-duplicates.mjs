/**
 * diff-slug-duplicates.mjs — 중복 쌍의 필드 차이 상세 비교 (읽기 전용)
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

const cleanPosts = new Map();
for (const p of posts) {
  const slug = String(p.slug || '').trim();
  if (slug && !slug.includes('/') && isPublished(p)) cleanPosts.set(slug, p);
}

const fmt = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : JSON.stringify(v)?.slice(0, 100));

for (const p of posts) {
  const slug = String(p.slug || '').trim();
  if (!slug.includes('/') || !isPublished(p)) continue;
  const clean = cleanPosts.get(slug.split('/').pop());
  if (!clean) continue;

  const diffs = [];
  const keys = new Set([...Object.keys(p), ...Object.keys(clean)]);
  for (const k of keys) {
    if (k === 'content') {
      const a = String(p.content || '').trim();
      const b = String(clean.content || '').trim();
      if (a !== b) {
        diffs.push(`content: legacy ${a.length}자 vs clean ${b.length}자 (공통 접두 ${(() => { let i = 0; while (i < Math.min(a.length, b.length) && a[i] === b[i]) i++; return i; })()}자)`);
      }
      continue;
    }
    if (JSON.stringify(p[k]) !== JSON.stringify(clean[k])) {
      diffs.push(`${k}: legacy=${fmt(p[k])} | clean=${fmt(clean[k])}`);
    }
  }
  console.log(`### ${p.id} vs ${clean.id}`);
  if (diffs.length === 0) console.log('  차이 없음');
  else diffs.forEach((d) => console.log('  ' + d));
}