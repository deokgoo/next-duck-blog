/**
 * artifact.mjs
 *
 * Firestore `artifacts` 컬렉션 CRUD — OpenCode artifact 스킬이 사용한다.
 *
 * 사용법:
 *   node scripts/artifact.mjs create --file <html파일> --title "제목" [--slug <slug>] [--visibility public|private] [--description "설명"] [--summary "한줄요약"] [--ttl-hours <시간|null>]
 *   node scripts/artifact.mjs create --kind spec --spec <json파일> --title "제목" [--summary "한줄요약"] [--rendered-html <html파일> --renderer-version <버전>] [...]
 *   node scripts/artifact.mjs list
 *   node scripts/artifact.mjs get --slug <slug>            # html/spec 포함 JSON 출력
 *   node scripts/artifact.mjs update --slug <slug> [--file <html파일>] [--spec <json파일>] [--rendered-html <html파일> --renderer-version <버전>] [--title "제목"] [--summary "한줄요약"] [--description "설명"] [--visibility public|private] [--ttl-hours <시간|null>]
 *   node scripts/artifact.mjs delete --slug <slug>
 *
 * 출력: JSON (stdin이 아닌 stdout). create는 { id, url } 반환.
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { createHash } from 'node:crypto';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { config: dotenvConfig } = require('dotenv');
dotenvConfig({ path: path.join(__dirname, '../.env.local'), quiet: true });

const missing = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'].filter(
  (k) => !process.env[k]
);
if (missing.length) {
  console.error(
    JSON.stringify({
      error: `missing firebase env vars: ${missing.join(', ')} — .env.local 또는 ~/.zshenv에 설정되어 있어야 한다.`,
    })
  );
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  }),
});

const db = getFirestore(admin.app(), process.env.FIREBASE_DATABASE_ID || '(default)');
const COLLECTION = 'artifacts';

/** lib/artifactHash.ts의 RENDERED_CACHE_MAX_BYTES와 동일한 값 (ADR 0008) */
const RENDERED_CACHE_MAX_BYTES = 900_000;

/** lib/artifactHash.ts의 specHash와 동일한 알고리즘 (SHA-256 hex) — 테스트로 동등성 고정 */
function specHash(spec) {
  return createHash('sha256').update(spec, 'utf8').digest('hex');
}

function renderedCacheSizeOk(spec, renderedHtml) {
  return Buffer.byteLength(spec, 'utf8') + Buffer.byteLength(renderedHtml, 'utf8') <= RENDERED_CACHE_MAX_BYTES;
}

/** 옵션 파일 읽기 — 값 없이 플래그만 넘긴 경우 명확한 오류 */
function readOptFile(value, flag) {
  if (value === undefined || value === null || value === false) return null;
  if (value === true) throw new Error(`${flag} requires a file path`);
  return fs.readFileSync(value, 'utf8');
}

/**
 * --ttl-hours 파싱 — 백엔드 lib/artifacts.ts computeTtlUpdate와 동일 semantics:
 * 미지정 = 변경 없음(undefined), "null" = 무한 전환(null), 양의 유한수 = N시간 후 만료.
 * 스킬 계약: 백엔드가 TTL을 지원하므로 무효 인자를 조용히 무시하지 않고 오류를 낸다.
 */
function parseTtlHours(value) {
  if (value === undefined || value === null || value === false) return undefined;
  if (value === true) throw new Error('--ttl-hours requires a value (positive hours or "null")');
  if (value === 'null') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error(`--ttl-hours must be a positive number or "null", got: ${value}`);
  }
  return n;
}

const HOUR_MS = 3_600_000;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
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

function generateSlug(length = 8) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let slug = '';
  for (let i = 0; i < length; i++) slug += chars[Math.floor(Math.random() * chars.length)];
  return slug;
}

function out(obj) {
  console.log(JSON.stringify(obj, null, 2));
}

async function uniqueSlug(preferred) {
  if (preferred) {
    const existing = await db.collection(COLLECTION).doc(preferred).get();
    if (existing.exists) throw new Error(`slug already exists: ${preferred}`);
    return preferred;
  }
  for (;;) {
    const slug = generateSlug();
    const existing = await db.collection(COLLECTION).doc(slug).get();
    if (!existing.exists) return slug;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0];

  if (command === 'create') {
    if (!args.title) throw new Error('create requires --title');
    const kind = args.kind === 'spec' ? 'spec' : 'html';
    if (kind === 'spec') {
      if (!args.spec) throw new Error('create with --kind spec requires --spec <json파일>');
      const specRaw = fs.readFileSync(args.spec, 'utf8');
      JSON.parse(specRaw); // 유효한 JSON인지 검증
      const renderedRaw = readOptFile(args['rendered-html'], '--rendered-html');
      if (renderedRaw && !renderedCacheSizeOk(specRaw, renderedRaw)) {
        throw new Error(
          `spec + renderedHtml exceeds ${RENDERED_CACHE_MAX_BYTES} bytes — bundle-mode output?`
        );
      }
      const slug = await uniqueSlug(args.slug);
      const now = Date.now();
      const data = {
        title: args.title,
        kind: 'spec',
        spec: specRaw,
        summary: args.summary || null,
        description: args.description || null,
        visibility: args.visibility === 'public' ? 'public' : 'private',
        createdAt: now,
        updatedAt: now,
      };
      const ttlHours = parseTtlHours(args['ttl-hours']);
      if (ttlHours !== undefined) {
        data.expiresAt = ttlHours === null ? null : now + ttlHours * HOUR_MS;
      }
      if (renderedRaw) {
        data.renderedHtml = renderedRaw;
        data.specHash = specHash(specRaw);
        data.rendererVersion = args['renderer-version'] || null;
        data.renderedAt = now;
      }
      await db.collection(COLLECTION).doc(slug).set(data);
      out({ id: slug, kind, url: `https://duckblog.dev/artifact/${slug}` });
      return;
    }
    if (!args.file) throw new Error('create requires --file (html)');
    const html = fs.readFileSync(args.file, 'utf8');
    const slug = await uniqueSlug(args.slug);
    const now = Date.now();
    const ttlHours = parseTtlHours(args['ttl-hours']);
    await db.collection(COLLECTION).doc(slug).set({
      title: args.title,
      kind: 'html',
      html,
      summary: args.summary || null,
      description: args.description || null,
      visibility: args.visibility === 'public' ? 'public' : 'private',
      createdAt: now,
      updatedAt: now,
      ...(ttlHours !== undefined
        ? { expiresAt: ttlHours === null ? null : now + ttlHours * HOUR_MS }
        : {}),
    });
    out({ id: slug, kind, url: `https://duckblog.dev/artifact/${slug}` });
    return;
  }

  if (command === 'list') {
    const snapshot = await db.collection(COLLECTION).orderBy('createdAt', 'desc').get();
    out(
      snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          title: d.title,
          kind: d.kind === 'spec' ? 'spec' : 'html',
          summary: d.summary || null,
          description: d.description || null,
          visibility: d.visibility,
          hasRenderedHtml: Boolean(d.renderedHtml),
          rendererVersion: d.rendererVersion || null,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
      })
    );
    return;
  }

  if (command === 'get') {
    if (!args.slug) throw new Error('get requires --slug');
    const doc = await db.collection(COLLECTION).doc(args.slug).get();
    if (!doc.exists) throw new Error(`not found: ${args.slug}`);
    out({ id: doc.id, ...doc.data() });
    return;
  }

  if (command === 'update') {
    if (!args.slug) throw new Error('update requires --slug');
    const ref = db.collection(COLLECTION).doc(args.slug);
    const doc = await ref.get();
    if (!doc.exists) throw new Error(`not found: ${args.slug}`);
    const updates = { updatedAt: Date.now() };
    const ttlHours = parseTtlHours(args['ttl-hours']);
    if (ttlHours !== undefined) {
      updates.expiresAt = ttlHours === null ? null : Date.now() + ttlHours * HOUR_MS;
    }
    if (args.file) updates.html = fs.readFileSync(args.file, 'utf8');
    const newSpec = args.spec ? fs.readFileSync(args.spec, 'utf8') : undefined;
    if (newSpec) JSON.parse(newSpec); // 유효한 JSON인지 검증
    const newRenderedHtml = readOptFile(args['rendered-html'], '--rendered-html') ?? undefined;

    // spec/renderedHtml 교체 규칙 (API computeCacheUpdates와 동일, ADR 0008):
    // 동시 → 원자 교체 + 해시 재계산 / spec만 → 캐시 무효화 / renderedHtml만 → 현재 spec 기준 해시 재계산
    const currentSpec = typeof doc.data().spec === 'string' ? doc.data().spec : undefined;
    if (newSpec || newRenderedHtml) {
      const finalSpec = newSpec ?? currentSpec;
      if (newRenderedHtml) {
        if (typeof finalSpec !== 'string') throw new Error('renderedHtml requires spec');
        if (!renderedCacheSizeOk(finalSpec, newRenderedHtml)) {
          throw new Error(
            `spec + renderedHtml exceeds ${RENDERED_CACHE_MAX_BYTES} bytes — bundle-mode output?`
          );
        }
      }
      if (newSpec) {
        updates.spec = newSpec;
        updates.kind = 'spec';
        if (newRenderedHtml) {
          updates.renderedHtml = newRenderedHtml;
          updates.specHash = specHash(newSpec);
          updates.rendererVersion = args['renderer-version'] || null;
          updates.renderedAt = Date.now();
        } else {
          updates.renderedHtml = null;
          updates.specHash = null;
          updates.rendererVersion = null;
          updates.renderedAt = null;
        }
      } else {
        updates.renderedHtml = newRenderedHtml;
        updates.specHash = specHash(finalSpec);
        updates.rendererVersion = args['renderer-version'] || null;
        updates.renderedAt = Date.now();
      }
    }
    if (args.title) updates.title = args.title;
    if (args.summary) updates.summary = args.summary;
    if (args.description) updates.description = args.description;
    if (args.visibility === 'public' || args.visibility === 'private') {
      updates.visibility = args.visibility;
    }
    await ref.update(updates);
    out({ id: args.slug, updated: Object.keys(updates).filter((k) => k !== 'updatedAt') });
    return;
  }

  if (command === 'delete') {
    if (!args.slug) throw new Error('delete requires --slug');
    await db.collection(COLLECTION).doc(args.slug).delete();
    out({ id: args.slug, deleted: true });
    return;
  }

  throw new Error(`unknown command: ${command || '(none)'} — use create|list|get|update|delete`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(JSON.stringify({ error: err.message }));
    process.exit(1);
  });