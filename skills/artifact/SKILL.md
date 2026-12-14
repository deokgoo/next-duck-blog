---
name: artifact
description: Use when the user asks to "make an artifact", create a small web app/widget/demo, or publish a shareable HTML page. Generates a standalone HTML page, iterates locally with version history, publishes to Firestore (served at duckblog.dev/artifact/{slug}), and returns a clickable link.
---

# Artifact Publish

사용자가 "아티팩트 만들어줘", "작은 앱/위젯/데모 만들어줘", "공유 가능한 페이지로 올려줘" 요청을 하면 이 스킬을 사용한다.

## 산출물 구조

- **로컬 작업 디렉터리**: `~/artifacts/{slug}/` — 모든 생성/수정은 여기서 이뤄진다
- **저장소**: Firestore `artifacts` 컬렉션 (문서 ID = slug) — 항상 **최신본만** 저장
- **서빙**: Next.js — `https://duckblog.dev/artifact/{slug}`
- **목록/관리**: `https://duckblog.dev/artifact` (관리자 로그인 필요)
- **가시성**: `public` = 링크 아는 누구나 접근, `private` = 관리자만 접근

### 로컬 디렉터리 규약

```
~/artifacts/{slug}/
├── index.html        # 현재본 (편집 대상은 이 파일 하나)
├── versions/
│   ├── v1.html       # 수정 전 스냅샷 누적 (롤백용)
│   └── v2.html
└── meta.json         # { "slug", "title", "summary", "visibility", "version", "publishedAt" }
```

- Firestore에는 버전 히스토리를 올리지 않는다 (비용 최소화). 히스토리는 로컬 `versions/`에만 존재.
- `meta.json`의 `summary`는 1~2문장 요약 — 발행 시 `--description`으로 Firestore에 전달한다.

## 워크플로

### 1. 로컬 생성

`~/artifacts/{slug}/` 디렉터리를 만들고 `index.html` + `meta.json`을 생성한다. slug는 사용자가 지정하거나 8자리 랜덤 문자열.

HTML 작성 기준 — **무게 최소화 원칙**:

- **vanilla JS/CSS 우선**. 대부분은 프레임워크 없이 충분하다
- React가 정~~~~히 필요할 때만: `react@18` UMD + `react-dom@18` UMD. **Babel standalone(약 3MB)은 최후 수단** — JSX가 필수일 때만 사용하고, 필요하면 사용자에게 알린다
- 외부 의존성은 CDN만 사용 (CSP 허용 호스트: unpkg.com, cdn.jsdelivr.net, cdnjs.cloudflare.com, esm.sh)
- 인라인 `<style>`/`<script>` 허용
- 언어는 사용자 요청에 맞춘다 (한국어 요청이면 UI 텍스트도 한국어)
- 디자인은 `references/design-guidelines.md`의 토큰과 체크리스트를 따른다

### 2. 로컬 미리보기

편집 결과를 브라우저 탭으로 확인한다: `~/artifacts/{slug}/index.html` (file:// URL로 열기)

- 스크린샷을 찍어 디자인 체크리스트(아래)를 통과하는지 스스로 검토한 뒤 발행한다
- 사용자에게 미리보기를 보여주고 피드백을 받을 수도 있다

### 3. 발행 (Firestore CLI 스크립트)

발행은 **이르게** 한다 — 링크를 확보한 뒤 수정하며 다듬는다. `$CLI`는 `~/.config/artifact/config.json`의 `cli` 키에서 해석 (`ARTIFACT_PUBLISH_CLI` 환경변수가 우선):

```bash
CLI="${ARTIFACT_PUBLISH_CLI:-$(node -p "require(process.env.HOME+'/.config/artifact/config.json').cli||''")}"
CLI="${CLI/#\~/$HOME}"   # ~ 확장
node "$CLI" create \
  --file ~/artifacts/{slug}/index.html \
  --title "제목" \
  --visibility public \
  --description "한 줄 요약 (meta.json의 summary)"
```

- `--slug` 생략 시 8자리 랜덤 slug 자동 생성 — 이 경우 로컬 디렉터리도 같은 slug로 맞춘다
- 출력 JSON: `{ "id": "...", "url": "https://duckblog.dev/artifact/..." }`
- 기본 가시성은 `private` — 사용자가 공개를 원하면 `--visibility public` 명시
- 발행 후 `curl -s -o /dev/null -w "%{http_code}" "https://duckblog.dev/artifact/{slug}"`로 200 확인

### 4. 반복 수정 (버전 스냅샷 → 갱신)

수정할 때마다 다음 순서를 지킨다:

1. **스냅샷**: 현재 `index.html`을 `versions/v{N}.html`로 복사 (N은 현재 버전+1, `meta.json`의 `version` 필드 갱신)
2. **편집**: `index.html` 수정 후 로컬 미리보기로 확인
3. **갱신**: Firestore 최신본 덮어쓰기

```bash
cp ~/artifacts/{slug}/index.html ~/artifacts/{slug}/versions/v{N}.html
# ... index.html 편집 ...
node "$CLI" update \
  --slug {slug} --file ~/artifacts/{slug}/index.html [--title ...] [--visibility public|private]
```

### 5. 롤백

`versions/v{N}.html`을 `index.html`로 복사한 뒤 `update`로 Firestore에 반영한다.

## 발행 전 체크리스트

`references/design-guidelines.md` 하단의 체크리스트를 발행 전에 통과한다. 핵심:

- 모바일 대응 (viewport meta, 반응형 레이아웃)
- 타이포/색상이 디자인 토큰 기준을 따르는가
- 빈 상태/로딩/에러 상태 처리
- 다크 모드 고려
- 불필요한 외부 의존성 제거, 페이지 무게 확인

## 관리 명령

```bash
SCRIPT="$CLI"   # config 해석 재사용
node "$SCRIPT" list                          # 목록 (html 제외)
node "$SCRIPT" get --slug {slug}             # html 포함 전체 조회
node "$SCRIPT" update --slug {slug} [--file ...] [--title ...] [--visibility public|private]
node "$SCRIPT" delete --slug {slug}
```

수정 후 검증은 `get`으로 html 반영 확인. 사용자에게 "공개로 전환해줘" 요청이면 `update --visibility public`.

## 주의

- Firestore 인증정보는 전역 환경변수(`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `FIREBASE_DATABASE_ID`)로 주입된다 — `~/.zshenv`에 설정되어 있으므로 별도 처리 불필요.
- 삭제는 즉시 반영된다 (캐시 없음).
- 배포 전에는 Vercel 수동 배포가 필요할 수 있다 — API/페이지 코드가 아직 프로덕션에 없으면 404일 수 있음. 이 경우 사용자에게 Vercel 배포를 요청한다.
- **spec 아티팩트(`kind: 'spec'`) 사용 가능** — json-render 기반. `cli/publish.mjs update --slug {slug} --spec {json}`로 적용. 기본은 spec(구조화·경량·상태 바인딩), 자유로운 커스텀 레이아웃이 필요할 때만 html. 스펙 포맷과 17개 컴포넌트 목록은 `references/spec-format.md` 참고.