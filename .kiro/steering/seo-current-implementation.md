---
inclusion: manual
---

# 현재 블로그 SEO 구현 현황

이 블로그에 실제로 적용된 SEO 구현을 코드 레벨로 정리한 문서.  
SEO 코드 작업 시 참고 기준으로 사용한다.

> 최종 대조일: 2026-12-28 (클론 `main` 기준). `lib/seo.ts`는 존재하지 않는다 — SEO 헬퍼는 `app/seo.tsx`에 있다.

---

## 1. 기술 SEO 인프라

| 기능 | 파일 | 비고 |
|---|---|---|
| sitemap.xml | `app/sitemap.ts` (`sitemap()`) | `revalidate = 3600`. `lib/firestore`의 `getAllPosts()` + `isPostPublishedAndReady()`로 발행 글만 포함. 기본 라우트('', blog, projects, about, architecture) priority 1.0, 5개 카테고리 허브 0.9, ko/en/jp 인덱스·홈·카테고리 허브·번역 포스트 포함. `/search`는 noindex라 제외 |
| robots.txt | `app/robots.ts` (`robots()`) | `allow: '/'`, `disallow: ['/admin/', '/api/']`, `sitemap: ${siteMetadata.siteUrl}/sitemap.xml` |
| IndexNow | `lib/indexnow.ts` (`submitUrlToIndexNow(urls)`) | `https://api.indexnow.org/indexnow` POST, `INDEXNOW_API_KEY` 없으면 조용히 건너뜀, 5초 타임아웃 |
| GSC 인증 | `app/api/google-site-verification/route.ts` + `next.config.js` rewrites | `/google{ID}.html` → `/api/google-site-verification` (`GOOGLE_SITE_VERIFICATION_ID`) |
| IndexNow 키 검증 | `next.config.js` rewrites | `/{key}.txt` → `/api/indexnow-key` (`INDEXNOW_API_KEY`) |
| Naver 웹마스터 | `data/siteMetadata.js` → `analytics.naverWebMasterId` | `NEXT_PUBLIC_NAVER_WEBMASTER_ID` 주입 |
| GA4 | `components/analytics/googleAnalytics.tsx` | `NEXT_PUBLIC_GOOGLE_ANALYTICS_ID` (`data/siteMetadata.js`의 `analytics.googleAnalytics`) |
| 보안 헤더 | `next.config.js` (`securityHeaders`, `headers()`) | `/(.*)` 전체에 CSP, Referrer-Policy(`strict-origin-when-cross-origin`), X-Frame-Options(`DENY`), X-Content-Type-Options(`nosniff`), X-DNS-Prefetch-Control(`on`), Strict-Transport-Security(`max-age=31536000; includeSubDomains; preload`), Permissions-Policy(`camera=(), microphone=(), geolocation=()`) 적용 |
| 구형 슬러그 리다이렉트 | `next.config.js` (`loadSlugRedirects()`, `redirects()`) | `data/slug-redirects.json`을 읽어 `permanent: true`(308)로 매핑 |

sitemap URL 패턴: `{siteMetadata.siteUrl}/blog/{category}/{slug}` (번역본은 `/en/blog/...`, `/jp/blog/...`)

---

## 2. 페이지별 메타데이터

### 공통 헬퍼 (`app/seo.tsx`)

```ts
genPageMetadata({ title, description, image, path, locale = 'ko_KR', languages }) → Metadata
blogIndexHreflang(): { ko, en, ja, 'x-default' }   // /blog, /en/blog, /jp/blog
categoryHreflang(category): { ko, en, ja, 'x-default' } // /blog/{cat} 등
```

- `path`를 전달하면 `alternates.canonical`과 OG `url`이 `${siteUrl}${path}`로 생성된다. **path를 생략하면 canonical을 내지 않는다** (과거 버그: canonical이 항상 루트로 고정되던 문제).
- `languages` 지정 시 `alternates.languages`로 hreflang 출력. `locale` 기본값 `ko_KR`, en 페이지는 `en_US`, jp 페이지는 `ja_JP`로 호출.
- OG: `siteName`, `images`(`image` 없으면 `siteMetadata.socialBanner`), `type: 'website'`. Twitter: `summary_large_image`, 동일 이미지.
- 사용처: ko/en/jp의 `blog/page.tsx`, `blog/[category]/page.tsx`, `about`, `projects`, `architecture`, `privacy-policies` 등 정적 페이지.

### 루트 레이아웃 (별도 `app/layout.tsx` 없음)

- `app/(ko)/layout.tsx`, `app/(en)/en/layout.tsx`, `app/(jp)/jp/layout.tsx`가 `app/_root-shell.tsx`의 `generateRootMetadata()`를 `generateMetadata`로 재export한다.
- `title.template`은 **`'%s'`** — 서픽스(`| Duck Blog`)를 붙이지 않는다. `default`는 Firestore `getAuthorBySlug('default')`의 `blogTitle`에서 파이프 이후를 제거한 값, 없으면 `siteMetadata.title` 폴백. description·socialBanner도 author 데이터 우선.
- OG: `siteName`, `images: [socialBanner]`, `type: 'website'`. **locale은 루트에서 설정하지 않는다** (en/jp 페이지에 ko locale 유입 방지), url도 페이지가 스스로 설정.
- `metadataBase: new URL(siteMetadata.siteUrl)`, RSS: `alternates.types['application/rss+xml']` → `${siteUrl}/feed.xml`.
- **루트 메타데이터에는 robots 설정을 두지 않는다.** noindex는 페이지 단위: `app/(ko)/(site)/search/layout.tsx`(`robots: { index: false, follow: false }`), `app/(ko)/(app)/admin/layout.tsx`, `artifact/*`, `unsubscribe` 등.

### 포스트 상세

- ko: `app/(ko)/(site)/blog/[category]/[...slug]/page.tsx`의 `generateMetadata()` — `alternates.canonical` 절대 URL, OG `type: 'article'`, `locale: 'ko_KR'`, `publishedTime`/`modifiedTime`, `authors`, `images`(`post.images` 없으면 `socialBanner`).
- en/jp: `app/_locale/post-page.tsx`의 `generateLocalePostMetadata()` — 번역본이 있으면 self canonical, 없으면 ko 원본 URL로 canonical. `languages`에 존재하는 번역만 hreflang으로 포함, `x-default`는 ko. locale은 `en_US`/`ja_JP`.
- JSON-LD `BlogPosting` (ko 상세 페이지와 `LocalePostPage` 양쪽에서 렌더): `headline`, `datePublished`, `dateModified`(없으면 `date` fallback), `description`, `url`, `mainEntityOfPage`, `image`(`images[0]` 또는 `socialBanner`), `publisher`(`Person`, `siteMetadata.author`), `author`(Person 목록).

### 카테고리 허브

- `app/(ko)/(site)/blog/[category]/page.tsx` (en/jp 대응 페이지도 동일 구조) — `genPageMetadata` + `categoryHreflang(category)`.
- 실제 카테고리는 `data/categoriesData.ts`의 5개: `architecture`, `ai`, `web`, `career`, `study`. **태그 페이지 라우트는 존재하지 않는다** (구 문서의 `app/(site)/[category]/tag/[tag]/page.tsx`는 폐기됨).

---

## 3. Firestore 필드 → SEO 매핑

| 필드 | 활용처 | 비고 |
|---|---|---|
| `title` | `<title>`, OG title, JSON-LD headline | 필수 |
| `summary` | `<meta description>`, OG description, JSON-LD description | 필수 — 비어있으면 SEO 손실 |
| `images` | OG image, Twitter image, JSON-LD image | 없으면 `socialBanner` fallback |
| `date` | JSON-LD datePublished, sitemap lastmod | ISO 형식 |
| `lastmod` | JSON-LD dateModified, sitemap lastmod | 없으면 `date` fallback |
| `translations` (`en`/`jp`) | hreflang `languages`, en/jp 페이지 canonical | 번역 없으면 ko URL로 canonical |
| `category` | URL `/blog/{category}/{slug}` | `data/categoriesData.ts`의 5개 키 |
| `slug` | URL 경로 | |
| `status` | `isPostPublishedAndReady()` 통과 시 sitemap·색인 포함 | |

---

## 4. 환경변수 체크리스트

```
NEXT_PUBLIC_SITE_URL           # siteMetadata.siteUrl — canonical·JSON-LD·hreflang URL 생성 핵심 (없으면 https://your-blog.vercel.app 폴백)
GOOGLE_SITE_VERIFICATION_ID    # GSC 인증
NEXT_PUBLIC_GOOGLE_ANALYTICS_ID
NEXT_PUBLIC_NAVER_WEBMASTER_ID
INDEXNOW_API_KEY               # 발행 즉시 색인 알림 (lib/indexnow.ts)
NEXT_UMAMI_ID                  # Umami (선택)
NEXT_PUBLIC_SITE_REPO          # siteMetadata.siteRepo (선택)
```

---

## 5. 잔여 개선 여지

| 항목 | 내용 |
|---|---|
| siteMetadata 기본값 | `data/siteMetadata.js`의 `siteUrl` 폴백이 `https://your-blog.vercel.app` — `NEXT_PUBLIC_SITE_URL` 미설정 시 모든 canonical이 틀어진다 |
| 루트 메타데이터 | `title.template: '%s'`라 하위 페이지 title에 블로그명이 붙지 않는다 — 의도된 동작 (2026-12-28 확인, 변경 전 검토 필요) |
| 내부 링크 | 연관 포스트 간 상호 링크 없음 (P3) |
