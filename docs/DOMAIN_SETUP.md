# 도메인 연결 작업 상태 — `duckblog.dev`

> 이 문서는 `duckblog.dev` 커스텀 도메인 연결 작업의 **진행 상태 전체 기록**이다.
> 어떤 세션에서든 이 파일만 읽으면 작업을 이어받을 수 있다.
> 마지막 업데이트: 2026-12-05 (도메인 연결 + 리다이렉트 완료, GSC/네이버 대기)

**현재 상태 요약 (2026-12-05):**
- ✅ Porkbun 등록 완료 ($8.75/1년, 만료 2027-12-04, 자동갱신 OFF). NS는 **Porkbun DNS로 복귀** (`curitiba/fortaleza/maceio/salvador.ns.porkbun.com`) — Vercel DNS 위임 시 "different owner" 차단이 발생해 NS 되돌리기로 우회
- ✅ Porkbun apex A 레코드: 파킹 ALIAS(id 608587863) 삭제 후 A(id 608853418) → `216.198.79.1` (Vercel edge 신규 IP, TTL 600)
- ✅ Vercel: `duckblog.dev` 등록 완료 (Production | Valid Configuration), `www.duckblog.dev` 제거, redirect 없음
- ✅ 리다이렉트: `duck-blog.vercel.app` → `duckblog.dev` **308** (Vercel 도메인 편집 다이얼로그에서 명시 설정, curl 308 + Location 확인)
- ✅ 리포지토리 URL 교체 `0f3eccc` + 문서 커밋 `119b142` (브랜치 `feat/add-study-category`)
- ✅ `https://duckblog.dev` HTTP 200 (TLS 유효), GSC/네이버 메타태그 렌더 중 (기존 vercel.app 인증 ID)
- ⚠️ **미완료**: 프로덕션 canonical/sitemap이 아직 `duck-blog.vercel.app` — `NEXT_PUBLIC_SITE_URL` env 미반영 상태 (Redeploy 필요)
- ⚠️ **남음**: GSC 속성 등록, 네이버 속성 등록 + 새 ID 반영, Vercel env 3종 일괄 반영 + Redeploy 1회
- Vercel support 케이스(Vercel Agent 챗)는 사용자가 직접 메시지 전송함 — 병행 추적

---

## 1. 배경

- 블로그: Duck Blog (Korean tech blog, Next.js 16 + Firebase CMS, Vercel 배포)
- 기존 주소: `https://duck-blog.vercel.app`
- 새 주소: **`https://duckblog.dev`**
- 도메인: Porkbun에서 등록 완료 ($8.75/1년, **자동갱신 OFF**)
- 원칙: 모든 URL(canonical/sitemap/IndexNow/OG)은 `NEXT_PUBLIC_SITE_URL` env에서 도출 → repo 측 작업은 env 교체만으로 처리

---

## 2. 완료된 작업

### 리포지토리 (2026-12-04, 이번 세션)
| 파일 | 변경 |
|---|---|
| `.env.local` | `NEXT_PUBLIC_SITE_URL=https://duckblog.dev` |
| `README.md` | 사이트 URL 2곳 (`duck-blog.vercel.app` → `duckblog.dev`) |
| `PROJECT_NOTES.md` | 배포 URL 1곳 |
| `docs/SEO.md` | live URL 1곳 |
| `data/siteMetadata.js` | 변경 없음 — `siteUrl`은 env를 읽고 폴백(`your-blog.vercel.app`)은 플레이스홀더라 그대로 |
| `.env.local.example` | 변경 없음 — 플레이스홀더라서 그대로 |

> ✅ 위 URL 교체분 + `docs/DOMAIN_SETUP.md`는 커밋 `0f3eccc`에 포함됨 (2026-12-05).

### 비관련 미커밋 (2026-10 세션, PROJECT_NOTES §7 참고)
디자인 토큰 관련 변경분(tailwind.config.js, layouts, Card 등)이 쌓여 있을 수 있음 — 커밋 시 구분해서 처리.

---

## 3. 남은 작업 (실행 순서)

### [✅] 1. Porkbun — 네임서버 (에이전트 완료, 2026-12-05)
- 최초에 Vercel DNS(`ns1/ns2.vercel-dns.com`)로 위임했으나 Vercel에서 `duckblog.dev` 추가 시
  "different owner" 차단 발생 → **Porkbun DNS로 복귀**하여 우회 (최종 상태)
- 최종 NS: `curitiba/fortaleza/maceio/salvador.ns.porkbun.com` (RDAP 확인)
- Porkbun UI 작업 노트: NS/DNS 편집 다이얼로그는 jQuery 기반 → 페이지 컨텍스트에서 `$.post` /
  전역 `nsDrawerSubmit()` 직접 호출로 저장 (fetch는 `Invalid request method`)
- ego-browser TaskSpace "add duckblog.dev domain on vercel" p1(Porkbun) 사용
- `dig`은 이 환경에서 차단 → RDAP(curl) 또는 `nslookup`으로 확인

### [✅] 2. Vercel — 도메인 등록 (완료, 2026-12-05)
- "different owner" 차단(POST `/api/domains` → 409) 시 **NS를 Porkbun DNS로 되돌려 우회** — Porkbun DNS가 활성 NS
- Porkbun apex에 파킹 ALIAS(id 608587863)가 있어 A 레코드 추가 차단 → 삭제 후 A 레코드(id 608853418) `216.198.79.1` 추가
  - Vercel "DNS Change Recommended" 배너 안내로 신규 edge IP `216.198.79.1`로 갱신
  - 확인: `nslookup duckblog.dev curitiba.ns.porkbun.com` → `216.198.79.1`
- Vercel domains 페이지: `duckblog.dev` **Production | Valid Configuration**
- `www.duckblog.dev`는 Actions → Disconnect Domain → Remove로 제거 완료 (apex만 운영 결정)
- Porkbun DNS 편집은 페이지 컨텍스트 jQuery `$.post`로만 가능 (fetch는 `Invalid request method`):
  `/api/domains/editDomainDNS` 등 (Cloudflare 기반 drawer는 `Could not find domain in account. (001)` 실패 빈번)

### [✅] 3. 리다이렉트 설정 (완료, 2026-12-05)
- 자동이 아니라 **명시 설정 필요**: `duck-blog.vercel.app` 행 → Actions → Edit → Redirect to Another Domain 라디오 → `duckblog.dev` 입력 → **autocomplete 옵션 클릭**(React 상태 반영 열쇠) → 308 선택 → Save
  - 주의: 다이얼로그의 `Remove` 버튼은 도메인 제거 확인창 — 리다이렉트 취소는 redirect combobox의 "Clear selected value"(X)
- 검증: `curl -sI "https://duck-blog.vercel.app/?nocache=..."` → `308` + `location: https://duckblog.dev/...`

### [ ] 4. Google Search Console (사용자)
- `search.google.com/search-console` → **속성 추가 → 도메인** → `duckblog.dev`
- 인증: **DNS TXT** (권장) — GSC가 주는 TXT 레코드를 **Porkbun DNS**에 추가 (NS가 Porkbun이므로 Vercel DNS 아님)
  - 대안: 메타태그 → GSC content 값 = `GOOGLE_SITE_VERIFICATION_ID`
  - 현재 프로덕션에 이미 `google-site-verification` content `1d03319f0ede5dc1` 렌더 중 (기존 vercel.app 속성용 ID)
- 기존 `duck-blog.vercel.app` 속성: **삭제 금지** (308로 신호 이전)

### [ ] 5. 네이버 웹마스터 (사용자)
- `searchadvisor.naver.com` → 사이트 관리 → **새 사이트 추가** `https://duckblog.dev`
- 인증: **메타태그** → 네이버가 주는 새 ID 복사
- ⚠️ 현재 프로덕션의 `naver-site-verification` `3884d7b87ded12a75e3e2ba6a101a34bebcf4715`는 **vercel.app 도메인 인증값** — duckblog.dev 속성으로는 동작 안 함
- → **새 ID를 에이전트에게 전달** (아래 6단계)

### [ ] 6. .env.local 네이버 ID 교체 (에이전트)
- `.env.local` 41행: `NEXT_PUBLIC_NAVER_WEBMASTER_ID=<새 ID>`
- ※ `NEXT_PUBLIC_` 접두 → 빌드 시점에 head meta에 인라인. **Redeploy 필수**

### [ ] 7. Vercel env 일괄 반영 + Redeploy 1번 (사용자/에이전트)
Settings → Environment Variables, 전 환경(production/preview):
| 변수 | 값 | 상태 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://duckblog.dev` | ⚠️ **미반영** — 현재 빌드 canonical/sitemap이 아직 `duck-blog.vercel.app` |
| `NEXT_PUBLIC_NAVER_WEBMASTER_ID` | 5단계에서 받은 새 ID | 기존값은 vercel.app ID |
| `GOOGLE_SITE_VERIFICATION_ID` | 4단계에서 메타태그 인증을 택한 경우만 (DNS 인증이면 추가 안 함) | 기존값 `1d03319f0ede5dc1` 렌더 중 |
- → **Redeploy 1번** (NEXT_PUBLIC 변수는 빌드 시점에 재반영됨)
- IndexNow: `INDEXNOW_API_KEY`가 Vercel env에 있는지 **확인만** — 있으면 그대로, 없으면 snippets.indexnow.org에서 발급해 추가 (키 자체는 도메인 무관, `keyLocation`이 siteUrl에서 도출되어 자동)

### [ ] 8. GSC sitemap 제출 (사용자)
- 새 `duckblog.dev` 속성 → **Sitemap** → `https://duckblog.dev/sitemap.xml` 제출
- URL 검사로 주요 페이지 크롤링 요청

### [ ] 9. 최종 검증 (에이전트)
```bash
curl -sI https://duckblog.dev            # 200 + 유효 인증서
curl -sI https://duck-blog.vercel.app    # 308 → https://duckblog.dev
curl -s https://duckblog.dev/sitemap.xml | head
curl -s https://duckblog.dev | grep -o 'naver-site-verification[^>]*'   # 새 ID 출력 확인
curl -s https://duckblog.dev | grep -o 'google-site-verification[^>]*'  # 메타 인증 시
```
- canonical/OG URL이 `duckblog.dev`로 도출되는지 포스트 페이지에서 확인
- 네이버 웹마스터에서 인증 상태 "완료" 확인 (Redeploy 후)

---

## 4. 관련 코드 위치 (참고)

| 항목 | 위치 |
|---|---|
| canonical/robots/sitemap | `NEXT_PUBLIC_SITE_URL` → `data/siteMetadata.js` (`siteUrl`) |
| robots host/sitemap | `app/robots.ts` |
| 네이버 meta | `app/layout.tsx` (~107행) — `process.env.NEXT_PUBLIC_NAVER_WEBMASTER_ID` |
| GSC meta | `app/layout.tsx` (~102행) — env 없으면 미렌더 |
| IndexNow | `lib/indexnow.ts` — `INDEXNOW_API_KEY` + `siteUrl`에서 host/keyLocation 도출, 키 파일 엔드포인트 자동 |
| Vercel 리다이렉트 | `vercel.json` — rewrite만 존재, 308은 Vercel 도메인 편집(3단계)에서 담당 |

---

## 5. 유의사항

- **Redeploy는 딱 1번**으로 최소화: 4·5단계(인증 ID 수집)를 먼저 하고 7단계에서 env 3종을 한꺼번에
- 네이버 인증 확인은 **Redeploy 완료 후**만 유효 (서버 렌더 HTML에서 meta를 읽음)
- GSC/네이버의 기존 vercel.app 속성은 둘 다 **유지** (308 기반 신호 이전)
- 작업 전체가 끝나면 이 문서의 [ ]들을 ✅로 갱신 + 본 파일 커밋
