---
name: artifact
description: Use when the user asks to "make an artifact", create a small web app/widget/demo, or publish a shareable HTML page. Generates a standalone HTML page, publishes it to Firestore (served at duckblog.dev/artifact/{slug}), and returns a clickable link.
---

# Artifact Publish

사용자가 "아티팩트 만들어줘", "작은 앱/위젯/데모 만들어줘", "공유 가능한 페이지로 올려줘" 요청을 하면 이 스킬을 사용한다.

## 산출물 구조

- 저장소: Firestore `artifacts` 컬렉션 (문서 ID = slug)
- 서빙: Next.js — `https://duckblog.dev/artifact/{slug}`
- 목록/관리: `https://duckblog.dev/artifact` (관리자 로그인 필요)
- 가시성: `public` = 링크 아는 누구나 접근, `private` = 관리자만 접근

## 워크플로

### 1. HTML 생성

완전한 독립 HTML 문서 하나를 임시 파일로 생성한다 (예: `/tmp/artifact-{slug}.html`):

- 외부 의존성은 CDN만 사용 (CSP 허용 호스트: unpkg.com, cdn.jsdelivr.net,cdnjs.cloudflare.com, esm.sh)
- React가 필요하면: `react@18` UMD + `react-dom@18` UMD + Babel standalone (`type="text/babel"`)
- 단순하면 vanilla JS/CSS로 충분
- 인라인 `<style>`/`<script>` 허용
- 디자인 기준: 모바일 대응, 모던한 타이포/색상, 다크 모드 고려, 빈 상태/로딩 상태 처리
- 언어는 사용자 요청에 맞춘다 (한국어 요청이면 UI 텍스트도 한국어)

### 2. 발행 (Firestore CLI 스크립트)

프로젝트 루트에서 실행. `.env.local`의 Firebase 인증정보를 자동 로드한다:

```bash
cd /Users/deokgoo/Documents/develop/next-duck-blog
node scripts/artifact.mjs create \
  --file /tmp/artifact-XXXX.html \
  --title "제목" \
  --visibility public \
  --description "한 줄 설명"
```

- `--slug` 생략 시 8자리 랜덤 slug 자동 생성
- 출력 JSON: `{ "id": "...", "url": "https://duckblog.dev/artifact/..." }`
- 기본 가시성은 `private` — 사용자가 공개를 원하면 `--visibility public` 명시

### 3. 검증 및 보고

```bash
curl -s -o /dev/null -w "%{http_code}" "https://duckblog.dev/artifact/{slug}"
```

200 확인 후 사용자에게 링크를 보고한다: `https://duckblog.dev/artifact/{slug}`

## 관리 명령

```bash
node scripts/artifact.mjs list                          # 목록 (html 제외)
node scripts/artifact.mjs get --slug {slug}             # html 포함 전체 조회
node scripts/artifact.mjs update --slug {slug} [--file ...] [--title ...] [--visibility public|private]
node scripts/artifact.mjs delete --slug {slug}
```

수정 후 검증은 `get`으로 html 반영 확인. 사용자에게 "공개로 전환해줘" 요청이면 `update --visibility public`.

## 주의

- Firestore 인증정보는 `.env.local`에만 있다. 스크립트가 자동 로드하므로 별도 처리 불필요.
- 삭제는 즉시 반영된다 (캐시 없음).
- 배포 전에는 Vercel 수동 배포가 필요할 수 있다 — API/페이지 코드가 아직 프로덕션에 없으면 404일 수 있음. 이 경우 사용자에게 Vercel 배포를 요청한다.