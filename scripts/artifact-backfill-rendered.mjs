/**
 * artifact-backfill-rendered.mjs
 *
 * kind=spec 아티팩트 문서에 renderedHtml 정적 캐시를 백필한다 (이슈 #96, ADR 0008).
 *
 * 대상 판정:
 * - renderedHtml 없음 → 대상 (missing)
 * - renderedHtml은 있으나 specHash가 현재 spec과 불일치 → 대상 (hash-mismatch)
 * - 해시 일치 → 스킵 (멱등성: 재렌더링하지 않음)
 *
 * 빌드: 로컬 artifact-build CLI(프로젝트 node_modules)로 정적 HTML 생성.
 * $bindState/watch 의존 spec은 정적 모드에서 거부되므로 해당 문서는 건너뛰고
 * 사유(static-refused)를 기록한다. 번들 모드 HTML은 올리지 않는다.
 *
 * 사용법:
 *   node scripts/artifact-backfill-rendered.mjs            # dry-run (쓰기 없음)
 *   node scripts/artifact-backfill-rendered.mjs --apply    # Firestore에 쓰기
 *
 * 출력: JSON 요약 { dryRun, total, targets: [{slug, reason}], skipped }
 */

import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';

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

/** lib/artifactHash.ts의 RENDERED_CACHE_MAX_BYTES와 동일한 값 */
const RENDERED_CACHE_MAX_BYTES = 900_000;
const MIN_RENDERER_VERSION = '0.2.0';

function specHash(spec) {
  return createHash('sha256').update(spec, 'utf8').digest('hex');
}

/**
 * 시맨틱 버전 비교 (a >= b). prerelease(예: '0.2.0-beta')는 같은 코어에서
 * release보다 낮게 취급한다. 파싱 실패(NaN 등)는 통과시키지 않는다 (PR #97 review).
 */
function versionGte(a, b) {
  const parse = (v) => {
    const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(v).trim());
    if (!m) return null;
    return { core: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ?? null };
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return false;
  for (let i = 0; i < 3; i++) {
    if (pa.core[i] !== pb.core[i]) return pa.core[i] > pb.core[i];
  }
  if (pa.pre === pb.pre) return true;
  // 코어가 같으면 prerelease < release
  if (pa.pre === null) return true;
  if (pb.pre === null) return false;
  // prerelease끼리는 문자열 비교 (단순화)
  return pa.pre >= pb.pre;
}

/** 프로젝트 로컬 artifact-build CLI 해석 + 버전 게이트 */
function resolveBuildCli() {
  const cli = path.join(__dirname, '../node_modules/artifact-renderer/dist/cli.js');
  if (!fs.existsSync(cli)) {
    throw new Error(
      `artifact-build CLI를 찾을 수 없다: ${cli} — 프로젝트에서 pnpm install 후 다시 실행하라`
    );
  }
  let version;
  try {
    version = execFileSync('node', [cli, '--version'], { encoding: 'utf8' }).trim();
  } catch (err) {
    throw new Error(`artifact-build --version 실행 실패: ${err.message}`);
  }
  if (!versionGte(version, MIN_RENDERER_VERSION)) {
    throw new Error(
      `artifact-renderer ${version} is below ${MIN_RENDERER_VERSION} — renderedHtml 백필은 0.2.0 정적 렌더링이 필요하다`
    );
  }
  return { cli, version };
}

function buildStaticHtml(cli, specRaw) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-backfill-'));
  try {
    const specFile = path.join(dir, 'spec.json');
    const outFile = path.join(dir, 'out.html');
    fs.writeFileSync(specFile, specRaw, 'utf8');
    execFileSync('node', [cli, '--spec', specFile, '--out', outFile], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return fs.readFileSync(outFile, 'utf8');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const apply = process.argv.includes('--apply');
  const { cli, version } = resolveBuildCli();

  const db = getFirestore(admin.app(), process.env.FIREBASE_DATABASE_ID || '(default)');
  const snapshot = await db.collection('artifacts').where('kind', '==', 'spec').get();

  const targets = [];
  const skipped = [];
  const now = Date.now();

  for (const doc of snapshot.docs) {
    const d = doc.data();
    const slug = doc.id;

    if (typeof d.spec !== 'string' || !d.spec) {
      skipped.push({ slug, reason: 'no-spec' });
      continue;
    }

    const currentHash = specHash(d.spec);
    let reason;
    if (typeof d.renderedHtml !== 'string' || !d.renderedHtml) {
      reason = 'missing';
    } else if (d.specHash !== currentHash) {
      reason = 'hash-mismatch';
    } else {
      // 멱등성: 해시 일치는 다시 렌더링하지 않는다
      skipped.push({ slug, reason: 'up-to-date' });
      continue;
    }

    // 정적 빌드 시도 — dry-run에서도 거부 사유를 알기 위해 빌드는 수행한다 (쓰기만 하지 않음)
    let html;
    try {
      html = buildStaticHtml(cli, d.spec);
    } catch (err) {
      const detail = String(err.stderr || err.message || '')
        .split('\n')
        .map((l) => l.trim())
        .find(Boolean) || 'build failed';
      targets.push({ slug, reason: 'static-refused', detail });
      continue;
    }

    if (Buffer.byteLength(d.spec, 'utf8') + Buffer.byteLength(html, 'utf8') > RENDERED_CACHE_MAX_BYTES) {
      targets.push({ slug, reason: 'too-large' });
      continue;
    }

    targets.push({ slug, reason, htmlBytes: Buffer.byteLength(html, 'utf8') });

    if (apply) {
      await doc.ref.update({
        renderedHtml: html,
        specHash: currentHash,
        rendererVersion: version,
        renderedAt: now,
        updatedAt: now,
      });
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: !apply,
        rendererVersion: version,
        total: snapshot.size,
        targets,
        skipped,
      },
      null,
      2
    )
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(JSON.stringify({ error: err.message }));
    process.exit(1);
  });