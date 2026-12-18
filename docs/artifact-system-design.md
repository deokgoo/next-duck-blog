# 아티팩트 시스템 설계 (Claude Artifacts 대체)

> 상태: **하이브리드 아키텍처 구현 완료 (2026-12-07)**
> 초기 설계(채팅 UI + mlx-swapper 프록시 + GitHub Pages)는 폐기됨. 최종 방식은 아래 기재.
>
> 갱신 이력:
> - 2026-12-06: 1단계 — HTML 아티팩트 + Firestore + iframe 뷰어
> - 2026-12-07: 2단계 — json-render 하이브리드(kind: spec|html), 로컬 버전 관리, summary/og 메타, requireAdmin. 결정 근거는 ADR 0003~0006 참조. 스킬은 전역(`~/.config/opencode/skill/artifact/`)이 단일 진실이며 프로젝트 사본(`.opencode/skill/artifact/`)은 삭제됨.
> - 2026-12-18: 3단계 — artifact-renderer 0.2.0 정적 렌더링 도입. spec 원본 유지 + 발행 시점 정적 HTML 캐시(renderedHtml). 결정 근거는 ADR 0008 참조.

## 1. 목표

- 에이전트(OpenCode)가 "아티팩트 만들어줘" 요청으로 독립 페이지를 생성해 고정 URL로 공유
- 별도 서버/터널 없음 — 기존 Vercel 배포 + Firestore만 사용
- 아티팩트별 공개/비공개 가시성 제어
- 페이지 성능 최소화: spec 아티팩트는 발행 시점 정적 HTML 캐시(renderedHtml)를 서빙하고, 캐시 미스 시 렌더러 지연 로딩, HTML 아티팩트는 sandbox iframe

## 2. 아키텍처 (하이브리드)

```
OpenCode 에이전트 (전역 artifact 스킬)
  │  로컬 작업: ~/artifacts/{slug}/ (index.html + versions/vN.html + meta.json)
  │  프리뷰: scripts/artifact-preview.mjs → ~/artifacts/_preview/{name}.html
  │  발행: node scripts/artifact.mjs create/update --kind spec|html ...
  │        (spec + artifact-build 0.2.0 정적 HTML을 --rendered-html로 함께 발행 — ADR 0008)
  ▼
Firestore `artifacts` 컬렉션 (문서 ID = slug)
  │  spec(원본) + renderedHtml(발행 시점 정적 캐시) + specHash/rendererVersion/renderedAt
  ▼
Next.js 서빙 (duckblog.dev)
  ├─ /artifact        목록 (관리자 전용)
  ├─ /artifact/[slug] 뷰어
  │    ├─ kind=html  → iframe srcdoc + sandbox (기존 방식)
  │    └─ kind=spec  → renderedHtml + specHash 일치 → iframe srcdoc (렌더러 번들 로드 없음)
  │                    불일치/없음 → ArtifactSpecRenderer 지연 로딩 (폴백)
  └─ /api/artifacts   CRUD (requireAdmin 게이트)
```

기본 경로는 json-render spec — AI가 카탈로그 제약 JSON 스펙을 생성하고, 네이티브 렌더링(iframe 없음, 임의 코드 실행 없음). 복잡한 경우(차트, 캔버스 애니메이션 등)는 HTML 탈출구.

## 3. 데이터 모델

Firestore `artifacts` 컬렉션, 문서 ID = slug(8자리 랜덤):

| 필드 | 타입 | 설명 |
|---|---|---|
| `title` | string | 제목 |
| `description` | string\|null | 한 줄 설명 |
| `kind` | `spec`\|`html` (기본 `html`) | 렌더 방식. 레거시 문서에 없으면 html로 간주 (무손실) |
| `spec` | string\|null | kind=spec일 때 JSON 스펙 문자열 (원본 — 항상 유지) |
| `html` | string\|null | kind=html일 때 완전한 독립 HTML 문서 |
| `renderedHtml` | string\|null | 발행 시점 정적 HTML 캐시 (ADR 0008). spec과 함께 저장, 목록 제외 |
| `specHash` | string\|null | spec 문자열의 SHA-256 hex — renderedHtml 무효화 판정 |
| `rendererVersion` | string\|null | renderedHtml을 만든 artifact-renderer 버전 |
| `renderedAt` | number\|null | renderedHtml 생성 시각 (epoch ms) |
| `summary` | string\|null | og 메타/목록용 요약 (레거시는 백필 예정) |
| `visibility` | `public`\|`private` | public = 링크 아는 누구나, private = 관리자만 |
| `createdAt` / `updatedAt` | number | epoch ms |

버전 히스토리는 Firestore에 저장하지 않는다(비용 최소화) — 로컬 `~/artifacts/{slug}/versions/`에만 보관 (ADR 0004). Firestore에는 항상 최신 버전만.

## 4. 구성 요소

| 파일 | 역할 |
|---|---|
| `lib/artifacts.ts` | 타입 + slug 생성 + `artifactKind()` + `toMeta()` + `canUseRenderedCache()` |
| `lib/artifactHash.ts` | `specHash()`(SHA-256 hex) + 합산 크기 상한(900KB) + `computeCacheUpdates()` (PUT 교체/무효화 규칙) |
| `artifact-renderer` (npm) | 커스텀 카탈로그(19개 컴포넌트, zod props 스키마) + spec 렌더러 + `artifact-build` CLI(정적 렌더링 기본, `--bundle` 인터랙티브) — 외부 저장소 `github.com/deokgoo/artifact-renderer` |
| `lib/auth/serverAuth.ts` | `requireAdmin` — 토큰 검증 + `NEXT_PUBLIC_ADMIN_EMAILS` 화이트리스트 |
| `app/api/artifacts/route.ts` | GET 목록(관리자), POST 생성(관리자, renderedHtml 수신) |
| `app/api/artifacts/[slug]/route.ts` | GET 단건(public 자유/private 관리자), PUT·DELETE(관리자). PUT은 spec/renderedHtml 원자 교체 + 캐시 무효화 |
| `app/(ko)/(app)/artifact/[slug]/page.tsx` | SSR 메타데이터(og 태그) + 뷰어 |
| `app/(ko)/(app)/artifact/[slug]/ArtifactViewerClient.tsx` | kind 분기 + renderedHtml 캐시 경로(해시 검증) + spec 렌더러 dynamic import 폴백 |
| `scripts/artifact.mjs` | Firestore CLI (create/list/get/update/delete, `--kind/--spec/--rendered-html/--renderer-version/--summary`) |
| `scripts/artifact-backfill-rendered.mjs` | renderedHtml 백필 (dry-run 기본, `--apply`로 쓰기, 멱등) |
| `scripts/artifact-preview.mjs` | spec 프리뷰 하네스 (esbuild + tailwind CLI → 단일 정적 HTML) |
| `~/.config/opencode/skill/artifact/SKILL.md` | 에이전트 스킬 워크플로 (단일 진실) |
| `~/.config/opencode/skill/artifact/references/design-guidelines.md` | 디자인 토큰 + 발행 전 품질 체크리스트 |

### 카탈로그 (19개 컴포넌트)

Stack, Card, Text, Button, TextInput, Textarea, Select, Checkbox, Badge, Stat, Alert, ProgressBar, Divider, Image, LinkButton, DataTable, Mermaid, Chart, HtmlEmbed

Mermaid는 다이어그램이 실제로 있을 때만 mermaid 라이브러리가 지연 로드된다. Chart는 chart.js를 사용할 때만 지연 로드된다.

- `@json-render/shadcn`(41개) 미사용 이유: tailwind ^4 peer dependency가 프로젝트의 tailwind 3.4.17과 충돌
- built-in 액션: `setState`, `pushState`, `removeState`, `validateForm` (params: `statePath`, `value` 등)
- props 표현식: `$state`, `$bindState`(양방향), `$item`/`$index`(반복), `$cond/$then/$else`, `$computed`

## 5. 보안

- 인증: `requireAdmin` — Firebase ID token 검증 + `NEXT_PUBLIC_ADMIN_EMAILS` 화이트리스트 (클라이언트 AuthContext와 동일 소스)
- spec 아티팩트: 임의 코드 실행 없음 — 카탈로그 스키마로 제약된 JSON만 렌더
- renderedHtml 캐시: 발행 시점 artifact-build 산출물(카탈로그 스키마 제약)을 sandbox iframe으로 서빙 — html 아티팩트와 동일 격리 (`allow-same-origin` 미부여). spec과 불일치하면 캐시를 버리고 렌더러 경로로 폴백 (ADR 0008)
- html 아티팩트: iframe sandbox (`allow-same-origin` 미부여) → 부모 페이지/쿠키 접근 불가
- CSP: CDN 호스트(unpkg, jsdelivr, cdnjs, esm.sh) script-src/style-src 허용
- Firestore 접근은 admin SDK만 사용 (클라이언트 직접 접근 없음)

## 6. 운영 메모

- Vercel 배포는 수동(`deploymentEnabled: false`) — API/페이지 변경은 수동 배포 필요
- `deokgoo/artifacts` GitHub 레포와 `ARTIFACTS_GITHUB_TOKEN`은 폐기됨
- Cloudflare 터널(`com.cloudflare.cloudflared`)은 중지 + 비활성화 완료
- 프리뷰 하네스 출력은 `~/artifacts/_preview/` (발행 전 로컬 `file://` 반복 작업용)
- 레거시 아티팩트: kind 필드 없음 = html (무손실), summary는 백필 예정
- renderedHtml 백필: `node scripts/artifact-backfill-rendered.mjs` (dry-run 기본) — 해시 불일치/부재 대상만 선별해 재렌더링, 멱등. 렌더러 버전 업그레이드 후 재실행 가능
- 정적 HTML 캐시는 블로그 다크모드 토글과 동기화되지 않는다 (자체 스타일, ADR 0008)