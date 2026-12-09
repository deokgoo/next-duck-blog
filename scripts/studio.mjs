/**
 * studio.mjs
 *
 * 집필 사이클(writing cycle) 관리 CLI — 터미널 OpenCode 세션에서 사용한다.
 * artifact.mjs와 동일하게 firebase-admin 직접 연결 (.env.local 자격증명).
 *
 * 상태 흐름: draft → ai-polishing → human-review → approved → (게시는 admin UI에서만)
 *
 * 사용법:
 *   node scripts/studio.mjs list [--status <status>] [--limit <n>]
 *   node scripts/studio.mjs get --slug <slug>
 *   node scripts/studio.mjs set-status --slug <slug> --status <draft|ai-polishing|human-review|approved>
 *   node scripts/studio.mjs add-version --slug <slug> --instruction "<사용자 지시 원문>" --summary "<에이전트 응답 요약>" [--diff "<변경 내용>" | --diff-file <경로>] [--agent <이름>]
 *   node scripts/studio.mjs versions --slug <slug> [--limit <n>]
 *   node scripts/studio.mjs version --slug <slug> --id <versionId>
 *
 * 출력: JSON (stdout).
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { config: dotenvConfig } = require('dotenv');
dotenvConfig({ path: path.join(__dirname, '../.env.local'), quiet: true });

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  }),
});

const db = getFirestore(admin.app(), process.env.FIREBASE_DATABASE_ID || '(default)');
const POSTS = 'posts';

// CLI가 설정할 수 있는 집필 사이클 상태. published/deleted는 admin UI 전용
// (캐시 무효화 + IndexNow 연동이 필요하므로 브라우저 쪽 API가 담당).
const CLI_STATUSES = ['draft', 'ai-polishing', 'human-review', 'approved'];

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      // 값이 "--"로 시작하는 경우(예: diff 내용 "--- a/...")도 값으로 인정한다.
      // 플래그로 인정하는 것은 "--flag" 또는 "--" 형태만.
      if (next === undefined || next === '--' || /^--[^-]/.test(next)) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(argv[i]);
    }
  }
  return args;
}

function out(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

function fail(message) {
  console.error(JSON.stringify({ error: message }, null, 2));
  process.exit(1);
}

function requireArg(args, key) {
  const value = args[key];
  if (!value || value === true) fail(`--${key} 값이 필요합니다.`);
  return value;
}

// slug → 문서 참조 해석. 문서 ID와 slug 필드가 다를 수 있으므로
// (예: 문서 ID "web--oauth2", slug 필드 "web/oauth2")
// 1) 문서 ID 직접 조회 2) slug 필드 쿼리 순으로 폴백한다.
async function resolvePostRef(slug) {
  if (!slug.includes('/')) {
    const ref = db.collection(POSTS).doc(slug);
    const doc = await ref.get();
    if (doc.exists) return ref;
  }
  const snap = await db.collection(POSTS).where('slug', '==', slug).limit(1).get();
  if (!snap.empty) return snap.docs[0].ref;
  return null;
}

function formatPost(doc) {
  const data = doc.data() || {};
  return {
    slug: doc.id,
    title: data.title || '',
    status: data.status || 'draft',
    date: data.date || null,
    lastmod: data.lastmod || null,
    summary: (data.summary || '').slice(0, 120),
  };
}

function formatVersion(doc, { includeDiff = false } = {}) {
  const data = doc.data() || {};
  const result = {
    id: doc.id,
    instruction: data.instruction || '',
    summary: data.summary || '',
    agent: data.agent || 'opencode',
    createdAt: data.createdAt || null,
  };
  if (includeDiff) result.diff = data.diff || '';
  return result;
}

async function cmdList(args) {
  const status = typeof args.status === 'string' ? args.status : null;
  const limit = Math.min(parseInt(args.limit, 10) || 50, 200);

  let query = db.collection(POSTS);
  if (status) {
    query = query.where('status', '==', status);
  }
  const snap = await query.limit(limit).get();

  const posts = snap.docs.map(formatPost);
  // status 쿼리가 아니면 정렬은 메모리에서 (소규모 집합 가정)
  if (!status) {
    posts.sort((a, b) => String(b.lastmod || b.date || '').localeCompare(String(a.lastmod || a.date || '')));
  }
  out({ count: posts.length, posts });
}

async function cmdGet(args) {
  const slug = requireArg(args, 'slug');
  const ref = await resolvePostRef(slug);
  if (!ref) fail(`포스트를 찾을 수 없습니다: ${slug}`);
  const doc = await ref.get();

  const versionsSnap = await ref.collection('versions').count().get();
  out({ ...formatPost(doc), versionCount: versionsSnap.data().count });
}

async function cmdSetStatus(args) {
  const slug = requireArg(args, 'slug');
  const status = requireArg(args, 'status');

  if (!CLI_STATUSES.includes(status)) {
    fail(`허용되지 않는 상태입니다: ${status}. 사용 가능: ${CLI_STATUSES.join(', ')} (published/deleted는 admin UI에서만 변경)`);
  }

  const docRef = await resolvePostRef(slug);
  if (!docRef) fail(`포스트를 찾을 수 없습니다: ${slug}`);
  const doc = await docRef.get();
  if (!doc.exists) fail(`포스트를 찾을 수 없습니다: ${slug}`);

  await docRef.update({ status, lastmod: new Date().toISOString() });
  out({ success: true, slug, status });
}

async function cmdAddVersion(args) {
  const slug = requireArg(args, 'slug');
  const instruction = requireArg(args, 'instruction');
  const summary = requireArg(args, 'summary');

  let diff = '';
  if (typeof args['diff-file'] === 'string') {
    diff = fs.readFileSync(args['diff-file'], 'utf-8');
  } else if (typeof args.diff === 'string') {
    diff = args.diff;
  }

  const ref = await resolvePostRef(slug);
  if (!ref) fail(`포스트를 찾을 수 없습니다: ${slug}`);

  const agent = typeof args.agent === 'string' ? args.agent : 'opencode';
  const versionRef = ref.collection('versions').doc();
  await versionRef.set({
    instruction,
    summary,
    diff,
    agent,
    createdAt: new Date().toISOString(),
  });

  out({ success: true, slug, versionId: versionRef.id });
}

async function cmdVersions(args) {
  const slug = requireArg(args, 'slug');
  const limit = Math.min(parseInt(args.limit, 10) || 20, 100);

  const ref = await resolvePostRef(slug);
  if (!ref) fail(`포스트를 찾을 수 없습니다: ${slug}`);

  const snap = await ref.collection('versions').get();

  // 소규모 컬렉션이므로 메모리 정렬 (단일 필드 orderBy도 신규 컬렉션에서
  // 자동 인덱스 생성 지연이 있어 회피)
  const versions = snap.docs
    .map((d) => formatVersion(d))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, limit);

  out({ slug, count: versions.length, versions });
}

async function cmdVersion(args) {
  const slug = requireArg(args, 'slug');
  const id = requireArg(args, 'id');

  const ref = await resolvePostRef(slug);
  if (!ref) fail(`포스트를 찾을 수 없습니다: ${slug}`);
  const doc = await ref.collection('versions').doc(id).get();
  if (!doc.exists) fail(`버전을 찾을 수 없습니다: ${slug}/${id}`);

  out(formatVersion(doc, { includeDiff: true }));
}

async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];
  const args = parseArgs(argv.slice(1));

  switch (command) {
    case 'list':
      await cmdList(args);
      break;
    case 'get':
      await cmdGet(args);
      break;
    case 'set-status':
      await cmdSetStatus(args);
      break;
    case 'add-version':
      await cmdAddVersion(args);
      break;
    case 'versions':
      await cmdVersions(args);
      break;
    case 'version':
      await cmdVersion(args);
      break;
    default:
      fail(
        `알 수 없는 명령: ${command || '(없음)'}\n사용법: list | get | set-status | add-version | versions | version`
      );
  }
}

main().catch((error) => {
  fail(error?.message || String(error));
});