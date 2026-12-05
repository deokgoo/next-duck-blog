# ADR 0002: 커스텀 도메인 `duckblog.dev` 이전과 검색 신호 마이그레이션

- **상태**: 승인됨 (Accepted)
- **날짜**: 2026-12-05
- **결정자**: Deokgoo Kim

---

## 1. 배경 및 문제점 (Context)

블로그는 `https://duck-blog.vercel.app` 서브도메인으로 운영되고 있었다. 이 상태의 문제점:

- **브랜드/신뢰도**: `.vercel.app` 서브도메인은 개인 프로젝트 이미지와 결합되어 있다.
- **검색엔진 신호 Ownership**: GSC·네이버 웹마스터 속성이 `vercel.app` 호스트에 묶여 있어, 도메인 교체 시 신호가 분산된다.
- **URL 파편화**: canonical/sitemap/OG/IndexNow가 모두 `NEXT_PUBLIC_SITE_URL` env에서 도출되는데, 이 값이 바뀌면 사이트 전체의 URL 신호가 한꺼번에 이동한다. 즉 환경 변수 1개의 교체가 사이트 전체의 SEO 설정을 좌우하는 구조다.

목표: **apex `duckblog.dev` 단일 호스트로 이전**하고, 기존 `duck-blog.vercel.app`의 검색엔진 신호를 308 리다이렉트로 승계시키면서, 기존 GSC/네이버 속성은 삭제하지 않는다.

---

## 2. 결정 사항 (Decision)

### ① 네임서버는 Porkbun DNS 유지 (Vercel DNS 위임 안 함)

- 최초에 NS를 Vercel DNS(`ns1/ns2.vercel-dns.com`)로 위임했으나, Vercel에서 `duckblog.dev` 추가 시 **"different owner" 차단(409)** 이 발생했다.
- NS를 Porkbun DNS(`curitiba/fortaleza/maceio/salvador.ns.porkbun.com`)로 되돌려 우회. DNS 관리는 Porkbun, 호스팅은 Vercel로 역할 분리.

### ② apex 전용, `www` 미사용

- `duckblog.dev`만 등록하고 `www.duckblog.dev`는 제거. 단일 정본 호스트로 신호를 모은다.

### ③ apex A 레코드 → Vercel 신규 edge IP

- Porkbun apex에 존재하던 파킹 ALIAS(id `608587863`)가 A 레코드 추가를 차단 → 삭제 후
  A 레코드(id `608853418`) → `216.198.79.1` (Vercel edge 신규 IP, TTL 600).

### ④ 구 도메인은 308 영구 리다이렉트

- `duck-blog.vercel.app` → `https://duckblog.dev` **308** (Vercel 도메인 편집에서 명시 설정).
- 308은 메서드·바디를 보존하는 영구 리다이렉트로, 검색엔진 신호 이전의 표준 수단이다.

### ⑤ URL은 전부 `NEXT_PUBLIC_SITE_URL`에서 파생

- canonical/robots/sitemap/OG/IndexNow는 repo에 하드코딩하지 않고 env 1개에서 도출.
  도메인 교체의 repo 측 작업은 env 교체 + Redeploy 1회로 완료된다.

### ⑥ 검색엔진 속성은 새 도메인에 새로 등록, 구 속성 유지

- **GSC**: `duckblog.dev` **도메인 속성** 추가 + DNS TXT 인증. 구 `duck-blog.vercel.app` URL 접두 속성은 삭제하지 않는다(308 기반 신호 이전).
- **네이버 웹마스터**: `https://duckblog.dev` 사이트 추가 + **HTML 메타태그 인증**(파일 업로드 미사용). 새 인증 ID를 env `NEXT_PUBLIC_NAVER_WEBMASTER_ID`에 반영하고 Redeploy.

### ⑦ robots.txt에서 잘못된 Host 지시어 제거

- robots.txt 생성에 `Host:` 라인이 있었는데, Đây는 Yandex 전용 지시어이고 Google은 파싱하지 않는다.
  제거하지 않으면 GSC 사이트맵 검증 파싱에 지장을 준다(PR #63). 최종 robots.txt는 `Sitemap:` 라인만 남는다.

### ⑧ 배포 트리거는 Deploy Hook로 우회

- GitHub → Vercel App 연동이 불안정해 git push 트리거가 간헐적으로 유실됐다.
  Vercel **Deploy Hook**(`main` 브랜치)을 생성해 `main` 머지 후 훅을 수동 실행하는 파이프라인으로 전환.

---

## 3. 실행 과정 (Timeline)

| 단계 | 내용 | 결과 |
|---|---|---|
| 1 | Porkbun에서 `duckblog.dev` 등록 ($8.75/1년, 만료 2027-12-04) | 완료 |
| 2 | NS를 Vercel DNS로 위임 시도 → "different owner" 차단 → Porkbun DNS로 복귀 | 우회 완료 |
| 3 | 파킹 ALIAS 삭제, A 레코드 `216.198.79.1` 추가 | 완료 |
| 4 | Vercel에 `duckblog.dev` 등록 (Production \| Valid Configuration), `www` 제거 | 완료 |
| 5 | repo의 `NEXT_PUBLIC_SITE_URL` 교체를 PR로 머지, env 반영 후 Redeploy | 완료 |
| 6 | `duck-blog.vercel.app` → 308 리다이렉트 설정 + curl 검증 | 완료 |
| 7 | GSC 도메인 속성 추가 + DNS TXT 인증 | 인증 완료 |
| 8 | 네이버 웹마스터 메타태그 인증 (CAPTCHA는 사용자가 직접 처리) | 인증 완료 |
| 9 | PR #63: robots.txt Host 지시어 제거 → Deploy Hook으로 배포 | 완료 |
| 10 | GSC에 `https://duckblog.dev/sitemap.xml` 제출 | 상태 **성공**, 발견된 페이지 98개 |

---

## 4. 검증 결과 (2026-12-05)

```bash
curl -sI https://duckblog.dev            # 200 + 유효 TLS
curl -sI https://duck-blog.vercel.app    # 308 → https://duckblog.dev/
curl -sI https://duckblog.dev/sitemap.xml # 200, application/xml, 엣지 캐시 헤더(age) 확인
```

- 프로덕션 HTML에 네이버 메타태그 `967400227254acd49a9dc7dba21d2daa01798749` 렌더 확인
- sitemap.xml/robots.txt/canonical 전부 `https://duckblog.dev` 기준
- GA4(`G-PN28LVMCKG`)는 웹 스트림에 도메인 제한이 없어 도메인 이전과 무관하게 트래픽 수집 지속 — 별도 작업 불필요

---

## 5. 교훈 및 트러블슈팅 (Lessons Learned)

1. **Vercel DNS 위임은 도메인 소유권 확인 과정에서 차단될 수 있다.** 서드파티 레지스트라(Porkbun) DNS를 유지하는 것이 더 단순하고 안정적이다.
2. **apex에 파킹 ALIAS가 남아 있으면 A 레코드 추가가 차단된다.** 등록 직후 파킹 레코드를 먼저 정리할 것.
3. **`NEXT_PUBLIC_` 변수는 빌드 시점에 인라인된다.** env 변경 후 반드시 Redeploy해야 하며, 인증 ID 수집을 먼저 마친 뒤 env를 한꺼번에 반영해 Redeploy를 1회로 최소화한다.
4. **Vercel env 변수는 Secret 타입에 `NEXT_PUBLIC_` 접두를 사용할 수 없다** (Type=Config로 생성).
5. **GSC 사이트맵 UI는 shadow DOM 기반 Angular다.** 자동화 시 `aria-label`으로 재귀 탐색하고, 버튼은 좌표 기반 native click이 필요하다.
6. **robots.txt에 검색엔진 비호환 지시어를 넣지 말 것.** 잘못된 `Host:` 한 줄이 GSC 사이트맵 검증을 망가뜨렸다.
7. **git 트리거 의존 배포는 간헐적으로 유실된다.** Deploy Hook을 병행해 배포 실행을 명시적으로 확인하는 것이 안전하다.

---

## 6. 관련 문서

- `docs/DOMAIN_SETUP.md` — 작업 상태 기록 (전체 완료로 갱신됨)
- `docs/SEO.md` — sitemap/robots/IndexNow 구성
- PR #62 (환경·문서), PR #63 (robots.txt Host 제거)