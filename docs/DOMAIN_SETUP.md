# 도메인 연결 작업 상태 — `duckblog.dev`

> 이 문서는 `duckblog.dev` 커스텀 도메인 연결 작업의 **진행 상태 전체 기록**이다.
> 어떤 세션에서든 이 파일만 읽으면 작업을 이어받을 수 있다.
> 마지막 업데이트: 2026-12-05 (Vercel 도메인 등록 차단 상태 기록)

**현재 상태 요약 (2026-12-05):**
- ✅ Porkbun NS 위임 완료 (`ns1/ns2.vercel-dns.com`, RDAP 확인)
- ✅ 리포지토리 URL 교체 + 이 문서 커밋: `0f3eccc` (브랜치 `feat/add-study-category`)
- ⛔ **차단**: Vercel에서 `duckblog.dev` 추가 시 `"The domain duckblog.dev already exists for a different owner"` 오류 (UI/API 모두 동일, 계정 스코프 도메인 목록은 비어 있음, claim 플로우도 404로 미동작)
- **해결 경로**: Vercel troubleshooting 문서 기준 → 팀 Domains 대시보드(`https://vercel.com/deokgoos-projects/~/domains`)의 **Connect External**로 `_vercel` TXT 레코드 발급 → Porkbun에 추가 → 소유권 검증 → 프로젝트에서 사용 가능. UI에 없으면 Vercel Agent 챗으로 human support 케이스escalation.
- ⚠️ ego-browser TaskSpace 2가 **사용자 컨트롤 상태** — 브라우저에서 사용자가 직접 제어 중. 이어할 때는 `takeOverTaskSpace(2)`로 재인계받아야 함.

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

### [✅] 1. Porkbun — 네임서버 위임 (에이전트 완료, 2026-12-05)
- NS를 `ns1.vercel-dns.com` / `ns2.vercel-dns.com`으로 교체 완료
- Porkbun API 응답 `error: 0` (성공), 레지스트리(RDAP)에서 확인:
  - `dig NS duckblog.dev @ns-tld*.charlestonroadregistry.com`이 잠시 빈 응답을 보였으나
  - RDAP(`https://rdap.org/domain/duckblog.dev`) nameservers = `ns1/ns2.vercel-dns.com`, last changed 2026-12-05 00:23 UTC
- Porkbun UI 작업 노트: NS 편집 다이얼로그는 jQuery 기반, `#nsDrawerButtons` span이 `display:none`이라
  버튼 클릭 불가 → `page.evaluate`에서 전역 `nsDrawerSubmit()` 직접 호출로 저장
- egо-browser TaskSpace id=2 (Page p1)가 열려 있음 — 단, 현재 **사용자 컨트롤 상태**(브라우저에서 사용자 직접 제어)
- 전파 확인: `dig NS duckblog.dev` (로컬 DNS 캐시 잔존 가능, 최대 48시간)

### [⛔] 2. Vercel — 도메인 등록 (차단: "different owner" 오류)
- 시도: `https://vercel.com/deokgoos-projects/duck-blog/settings/domains`에서 Add →
  `"The domain duckblog.dev already exists for a different owner"` / `"Couldn't add 1 domain"`
- API 확인 결과: POST `/api/domains` → 409 `domain_already_exists`, POST `/api/projects/duck-blog/domains` → 400 `invalid_domain`,
  계정에등록된 도메인 목록은 비어 있음(`{"domains":[]}`), `GET /api/domains/duckblog.dev` → 404, claim/verify 라우트 전부 404
- 레지스트리(RDAP)상 이번 달 신규 등록본이며 이전 이력 없음 → Vercel 측 오류로 판단
- **다음 시도 순서**:
  1. `https://vercel.com/deokgoos-projects/~/domains` → **Connect External** → `_vercel` TXT 레코드 확인
  2. Porkbun DNS에 TXT 추가 → Vercel에서 소유권 검증
  3. 프로젝트 Settings → Domains에서 `duckblog.dev` 재시도 (NS가 Vercel DNS를 이미 가리키므로 자동 검증 + TLS 발급 기대)
  4. UI에 Connect External이 없으면 Vercel Agent 챗( Support → New Case)에서 human 케이스 생성 요청
- `www`는 미결정 — 이번엔 **apex만** 진행 (사용자 결정)

### [ ] 3. Vercel — 도메인 우선순위 (사용자)
- Domains 목록에서 `duckblog.dev`를 `duck-blog.vercel.app` **위로** 드래그
- → 위쪽이 main이 되어 `duck-blog.vercel.app` → `duckblog.dev` **301 자동**

### [ ] 4. Google Search Console (사용자)
- `search.google.com/search-console` → **속성 추가 → 도메인** → `duckblog.dev`
- 인증: **DNS TXT** (권장) — GSC가 주는 TXT 레코드를 **Vercel DNS**(프로젝트 → Settings → DNS)에 추가
  - 대안: 메타태그 → GSC content 값 = `GOOGLE_SITE_VERIFICATION_ID` (7단계 env에 추가)
- 기존 `duck-blog.vercel.app` 속성: **삭제 금지** (301로 신호 이전)
- ⚠️ 기존 `.env.local`에는 `GOOGLE_SITE_VERIFICATION_ID`가 **없음** (layout은 env 없을 때 meta 렌더 안 함) → 이번 작업에서 처음 설정

### [ ] 5. 네이버 웹마스터 (사용자)
- `searchadvisor.naver.com` → 사이트 관리 → **새 사이트 추가** `https://duckblog.dev`
- 인증: **메타태그** → 네이버가 주는 새 ID 복사
- ⚠️ 기존 `NEXT_PUBLIC_NAVER_WEBMASTER_ID=3884d7b87ded12a75e3e2ba6a101a34bebcf4715`는 **vercel.app 도메인 인증값** — 새 도메인에서는 동작 안 함
- → **새 ID를 에이전트에게 전달** (아래 6단계)

### [ ] 6. .env.local 네이버 ID 교체 (에이전트)
- `.env.local` 41행: `NEXT_PUBLIC_NAVER_WEBMASTER_ID=<새 ID>`
- ※ `NEXT_PUBLIC_` 접두 → 빌드 시점에 head meta에 인라인. **Redeploy 필수**

### [ ] 7. Vercel env 일괄 반영 + Redeploy 1번 (사용자)
Settings → Environment Variables, 전 환경(production/preview):
| 변수 | 값 |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://duckblog.dev` |
| `NEXT_PUBLIC_NAVER_WEBMASTER_ID` | 5단계에서 받은 새 ID |
| `GOOGLE_SITE_VERIFICATION_ID` | 4단계에서 메타태그 인증을 택한 경우만 (DNS 인증이면 추가 안 함) |
- → **Redeploy 1번** (NEXT_PUBLIC 변수는 빌드 시점에 재반영됨)
- IndexNow: `INDEXNOW_API_KEY`가 Vercel env에 있는지 **확인만** — 있으면 그대로, 없으면 snippets.indexnow.org에서 발급해 추가 (키 자체는 도메인 무관, `keyLocation`이 siteUrl에서 도출되어 자동)

### [ ] 8. GSC sitemap 제출 (사용자)
- 새 `duckblog.dev` 속성 → **Sitemap** → `https://duckblog.dev/sitemap.xml` 제출
- URL 검사로 주요 페이지 크롤링 요청

### [ ] 9. 최종 검증 (에이전트)
```bash
curl -sI https://duckblog.dev            # 200 + 유효 인증서
curl -sI https://duck-blog.vercel.app    # 301 → https://duckblog.dev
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
| Vercel 301 | `vercel.json` — rewrite만 존재, 301은 Vercel 도메인 우선순위(3단계)가 담당 |

---

## 5. 유의사항

- **Redeploy는 딱 1번**으로 최소화: 4·5단계(인증 ID 수집)를 먼저 하고 7단계에서 env 3종을 한꺼번에
- 네이버 인증 확인은 **Redeploy 완료 후**만 유효 (서버 렌더 HTML에서 meta를 읽음)
- GSC/네이버의 기존 vercel.app 속성은 둘 다 **유지** (301 기반 자연스러운 신호 이전)
- Porkbun은 이 개발 환경에서 접근 불가(Cloudflare 403) → 1단계는 사용자 브라우저에서
- 작업 전체가 끝나면 이 문서의 [ ]들을 ✅로 갱신 + 본 파일 커밋
