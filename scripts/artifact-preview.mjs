import { build } from 'esbuild';
import { execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';

/**
 * artifact-preview.mjs
 *
 * spec 아티팩트(kind: 'spec')의 로컬 미리보기 HTML을 생성한다.
 * 렌더러 + 카탈로그 + tailwind를 단일 정적 파일로 번들링하므로
 * file://로 열어 바로 확인할 수 있다.
 *
 * 사용법:
 *   node scripts/artifact-preview.mjs --spec <spec.json> [--out <html파일>]
 *   node scripts/artifact-preview.mjs --dir ~/artifacts/{slug}   # spec.json 읽기
 *
 * 출력 기본값: ~/artifacts/_preview/{이름}.html
 */

const __dirname = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(__dirname, '..');

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith('--')) {
    args[process.argv[i].slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true;
  }
}

let specFile = args.spec;
let name = args.spec ? path.basename(args.spec, '.json') : null;
if (args.dir) {
  specFile = path.join(args.dir.replace('~', os.homedir()), 'spec.json');
  name = path.basename(path.resolve(args.dir.replace('~', os.homedir())));
}
if (!specFile || !fs.existsSync(specFile)) {
  console.error('사용법: node scripts/artifact-preview.mjs --spec <spec.json> [--out <html>] | --dir <디렉터리>');
  process.exit(1);
}

const specRaw = fs.readFileSync(specFile, 'utf8');
JSON.parse(specRaw); // 유효성 검증

const outDir = path.join(os.homedir(), 'artifacts', '_preview');
const outFile = args.out && args.out !== true ? args.out : path.join(outDir, `${name}.html`);
fs.mkdirSync(path.dirname(outFile), { recursive: true });

// 1) 렌더러 번들 (esbuild)
const entry = `
import { createRoot } from 'react-dom/client';
import ArtifactSpecRenderer from '${path.join(ROOT, 'components/artifact/ArtifactSpecRenderer.tsx').replace(/\\/g, '/')}';
const data = document.getElementById('spec-data');
const spec = JSON.parse(data ? data.textContent : '{}');
createRoot(document.getElementById('root')).render(<ArtifactSpecRenderer spec={spec} />);
`;
const entryFile = path.join(outDir, '_entry.tsx');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(entryFile, entry);

const result = await build({
  stdin: { contents: entry, resolveDir: ROOT, loader: 'tsx' },
  bundle: true,
  minify: true,
  format: 'iife',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: { '@': ROOT },
  write: false,
  logLevel: 'silent',
});
const bundleJs = result.outputFiles[0].text;
fs.rmSync(entryFile, { force: true });

// 2) tailwind CSS (프로젝트 tailwind 3.4 설정과 동일 토큰, 다크모드 class)
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'artifact-preview-'));
const twConfig = path.join(tmpDir, 'tailwind.config.js');
const twInput = path.join(tmpDir, 'input.css');
const twOutput = path.join(tmpDir, 'output.css');
fs.writeFileSync(
  twConfig,
  `module.exports = {
  darkMode: 'class',
  content: [
    '${path.join(ROOT, 'components/artifact/ArtifactSpecRenderer.tsx').replace(/\\/g, '/')}',
    '${path.join(ROOT, 'lib/artifactCatalog.ts').replace(/\\/g, '/')}',
  ],
  theme: { extend: {} },
  plugins: [],
};`
);
fs.writeFileSync(twInput, '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');
execFileSync(
  path.join(ROOT, 'node_modules/.bin/tailwindcss'),
  ['-c', twConfig, '-i', twInput, '-o', twOutput, '--minify'],
  { stdio: 'pipe' }
);
const tailwindCss = fs.readFileSync(twOutput, 'utf8');
fs.rmSync(tmpDir, { recursive: true, force: true });

// 3) 단일 HTML 조립 (spec JSON 인라인)
const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>아티팩트 미리보기 — ${name}</title>
<style>${tailwindCss}</style>
</head>
<body class="bg-white dark:bg-[#0d1017]">
<div id="root"></div>
<script id="spec-data" type="application/json">${specRaw.replace(/</g, '\\u003c')}</script>
<script>${bundleJs}</script>
</body>
</html>`;

fs.writeFileSync(outFile, html);
console.log(JSON.stringify({ preview: outFile, sizeKB: Math.round(html.length / 1024) }));