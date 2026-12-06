# 아티팩트 시스템 설계 (Claude Artifacts 대체)

> 상태: **구현 완료 (2026-12-06)**
> 초기 설계(채팅 UI + mlx-swapper 프록시 + GitHub Pages)는 폐기됨. 최종 방식은 아래 기재.

## 1. 목표

- 에이전트(OpenCode)가 "아티팩트 만들어줘" 요청으로 독립 HTML 페이지를 생성해 고정 URL로 공유
- 별도 서버/터널 없음 — 기존 Vercel 배포 + Firestore만 사용
- 아티팩트별 공개/비공개 가시성 제어

## 2. 아키텍처

```
OpenCode 에이전트 (.opencode/skill/artifact 스킬)
  │  node scripts/artifact.mjs create --file <html> --title ... --visibility ...
  ▼
Firestore `artifacts` 컬렉션 (문서 ID = slug)
  │
  ▼
Next.js 서빙 (duckblog.dev)
  ├─ /artifact        목록 (관리자 전용, ProtectedRoute)
  ├─ /artifact/[slug] 뷰어 (iframe srcdoc + sandbox)
  └─ /api/artifacts   CRUD (verifyAuth 게이트)
```

## 3. 데이터 모델

Firestore `artifacts` 컬렉션, 문서 ID = slug(8자리 랜덤):

| 필드 | 타입 | 설명 |
|---|---|---|
| `title` | string | 제목 |
| `description` | string\|null | 한 줄 설명 |
| `html` | string | 완전한 독립 HTML 문서 |
| `visibility` | `public`\|`private` | public = 링크 아는 누구나, private = 관리자만 |
| `createdAt` / `updatedAt` | number | epoch ms |

## 4. 구성 요소

| 파일 | 역할 |
|---|---|
| `lib/artifacts.ts` | 타입 + slug 생성 + toMeta(html 제외) |
| `app/api/artifacts/route.ts` | GET 목록(관리자), POST 생성(관리자) |
| `app/api/artifacts/[slug]/route.ts` | GET 단건(public 자유/private 관리자), PUT·DELETE(관리자) |
| `app/(ko)/(app)/artifact/page.tsx` | 목록 페이지 — ProtectedRoute로 관리자 게이트 |
| `app/(ko)/(app)/artifact/[slug]/page.tsx` | 뷰어 — iframe srcdoc, sandbox="allow-scripts allow-modals allow-popups allow-forms allow-pointer-lock" |
| `scripts/artifact.mjs` | 스킬용 Firestore CLI (create/list/get/update/delete) |
| `.opencode/skill/artifact/SKILL.md` | 에이전트 스킬 워크플로 |

## 5. 보안

- 인증: Firebase ID token → `verifyAuth`(adminAuth.verifyIdToken) + `NEXT_PUBLIC_ADMIN_EMAILS` 화이트리스트
- iframe sandbox: `allow-same-origin` 미부여 → 아티팩트 스크립트가 부모 페이지/쿠키 접근 불가
- CSP: 아티팩트 CDN 호스트(unpkg, jsdelivr, cdnjs, esm.sh)를 script-src/style-src에 허용
- Firestore 접근은 admin SDK만 사용 (클라이언트 직접 접근 없음)

## 6. 운영 메모

- Vercel 배포는 수동(`deploymentEnabled: false`) — API/페이지 변경은 수동 배포 필요
- `deokgoo/artifacts` GitHub 레포와 `ARTIFACTS_GITHUB_TOKEN`은 폐기됨 (env에서 제거 완료)
- Cloudflare 터널(`com.cloudflare.cloudflared`)은 중지 + 비활성화 완료