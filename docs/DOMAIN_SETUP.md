# 도메인 연결 작업 상태 — `duckblog.dev`

> 이 문서는 `duckblog.dev` 커스텀 도메인 연결 작업의 **진행 상태 전체 기록**이다.
> 마지막 업데이트: 2026-12-05 (**전체 완료** — 도메인 연결, 리다이렉트, GSC/네이버 인증, 사이트맵 제출 성공)
> 사후 기록(ADR): `docs/adr/0002-domain-migration-to-duckblog-dev.md`

**현재 상태 요약 (2026-12-05): ✅ 전체 완료**
- ✅ Porkbun 등록 완료 ($8.75/1년, 만료 2027-12-04, 자동갱신 OFF). NS는 **Porkbun DNS로 복귀** (`curitiba/fortaleza/maceio/salvador.ns.porkbun.com`) — Vercel DNS 위임 시 "different owner" 차단이 발생해 NS 되돌리기로 우회
- ✅ Porkbun apex A 레코드: 파킹 ALIAS(id 608587863) 삭제 후 A(id 608853418) → `216.198.79.1` (Vercel edge 신규 IP, TTL 600)
- ✅ Vercel: `duckblog.dev` 등록 완료 (Production | Valid Configuration), `www.duckblog.dev` 제거, redirect 없음
- ✅ 리다이렉트: `duck-blog.vercel.app` → `duckblog.dev` **308** (curl 308 + Location 확인)
- ✅ `NEXT_PUBLIC_SITE_URL` env 반영 + Redeploy — 프로덕션 canonical/sitemap 모두 `https://duckblog.dev`
- ✅ GSC 도메인 속성 DNS TXT 인증 완료, sitemap 제출 상태 **성공** (발견된 페이지 98개)
- ✅ 네이버 웹마스터 메타태그 인증 완료 (새 ID `967400227254acd49a9dc7dba21d2daa01798749`)
- ✅ robots.txt Host 지시어 제거 (PR #63) — 사이트맵 파싱 정상
- ✅ GA4(`G-PN28LVMCKG`)는 도메인 무관하게 수집 지속 — 별도 작업 불필요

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

## 3. 단계별 작업 기록 (전부 완료)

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

### [✅] 4. Google Search Console (완료, 2026-12-05)
- **도메인 속성** `duckblog.dev` 추가 + **DNS TXT** 인증 (Porkbun DNS에 TXT 추가)
- 기존 `duck-blog.vercel.app` URL 접두 속성: 삭제하지 않고 유지 (308로 신호 이전)
- 참고: layout에 렌더 중인 `google-site-verification` `1d03319f0ede5dc1`은 구 vercel.app 속성용 — DNS TXT 인증이므로 새 도메인에는 무관

### [✅] 5. 네이버 웹마스터 (완료, 2026-12-05)
- `https://duckblog.dev` 사이트 추가 + **HTML 메타태그** 인증 (파일 업로드 미사용)
- 새 인증 ID `967400227254acd49a9dc7dba21d2daa01798749` — CAPTCHA는 사용자가 직접 처리

### [✅] 6. 네이버 ID 반영 (완료, 2026-12-05)
- `NEXT_PUBLIC_NAVER_WEBMASTER_ID`를 새 ID로 교체 — 프로덕션 HTML에 렌더 확인됨

### [✅] 7. Vercel env 반영 + Redeploy (완료, 2026-12-05)
| 변수 | 값 | 상태 |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://duckblog.dev` | ✅ 반영 — canonical/sitemap `duckblog.dev` 도출 확인 |
| `NEXT_PUBLIC_NAVER_WEBMASTER_ID` | 새 ID | ✅ 반영 (Type=Config, All Environments) |
| `GOOGLE_SITE_VERIFICATION_ID` | 미사용 | GSC는 DNS TXT 인증이므로 env 불필요 |
- Vercel 제한: Secret 타입에는 `NEXT_PUBLIC_` 접두 사용 불가 → **Type=Config**로 생성
- NAVER 계열 변수는 Production 환경에만 반영
- → Redeploy 후 프로덕션 검증 완료

### [✅] 8. GSC sitemap 제출 (완료, 2026-12-05)
- `https://duckblog.dev/sitemap.xml` 제출 → 상태 **성공**, 발견된 페이지 98개
- 단, 최초 제출 시 robots.txt의 `Host:` 지시어가 파싱을 방해 → PR #63(`95bf88f`)으로 제거 후 정상화

### [✅] 9. 최종 검증 (완료, 2026-12-05)
```bash
curl -sI https://duckblog.dev            # 200 + 유효 인증서 ✅
curl -sI https://duck-blog.vercel.app    # 308 → https://duckblog.dev ✅
curl -s https://duckblog.dev/sitemap.xml | head  # 200, application/xml ✅
curl -s https://duckblog.dev | grep -o 'naver-site-verification[^>]*'   # 새 ID 렌더 ✅
```
- canonical/sitemap/robots 전부 `https://duckblog.dev` 기준 확인
- GA4(`G-PN28LVMCKG`) 웹 스트림은 도메인 제한 없음 → 수집 지속, 별도 작업 불필요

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

- Redeploy는 1회로 최소화: 인증 ID 수집(4·5단계)을 먼저 하고 env를 한꺼번에 반영
- 네이버 인증 확인은 Redeploy 완료 후만 유효 (서버 렌더 HTML에서 meta를 읽음)
- GSC/네이버의 기존 vercel.app 속성은 둘 다 유지 (308 기반 신호 이전)
