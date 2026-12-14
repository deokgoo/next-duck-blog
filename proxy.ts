import { NextRequest, NextResponse } from 'next/server';

type SupportedLocale = 'en' | 'jp';

// 국가 코드 → locale 매핑
const GEO_LOCALE_MAP: Record<string, SupportedLocale> = {
  // 영어권
  US: 'en',
  GB: 'en',
  AU: 'en',
  CA: 'en',
  NZ: 'en',
  SG: 'en',
  // 일본
  JP: 'jp',
};

// 크롤러 감지 — hreflang 인덱싱 preservation을 위해 redirect 생략.
// Googlebot 등 검색엔진 크롤러는 원문(한국어) URL을 그대로 크롤링해야 한다.
const CRAWLER_RE =
  /googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex|naver|bingpreview|adsbot|mediapartners|lighthouse|headless|crawler|spider|\bbot\b/i;

// redirect 대상 경로(한국어 원본 라우트)만 판별.
// locale 라우트(/en, /jp)와 그 하위는 절대 다시 redirect하지 않는다.
function isRedirectablePath(pathname: string): boolean {
  if (pathname === '/') return true;
  if (pathname === '/blog' || pathname.startsWith('/blog/')) return true;
  return ['/about', '/projects', '/architecture', '/privacy-policies', '/search'].includes(
    pathname
  );
}

export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // 대상 경로가 아니면 통과
  if (!isRedirectablePath(pathname)) return NextResponse.next();

  // 크롤러는 통과 — hreflang/원문 인덱싱 보존
  const userAgent = request.headers.get('user-agent') || '';
  if (CRAWLER_RE.test(userAgent)) return NextResponse.next();

  // Vercel이 주입하는 geo 헤더 (로컬 dev에서는 없음)
  // Cloudflare 프록시 뒤에서는 x-vercel-ip-country가 엣지 위치를 반영할 수 있으므로
  // CF-IPCountry를 우선 확인 (실제 클라이언트 국가)
  const country = request.headers.get('cf-ipcountry') || request.headers.get('x-vercel-ip-country');
  if (!country) return NextResponse.next();

  const targetLocale = GEO_LOCALE_MAP[country];
  if (!targetLocale) return NextResponse.next(); // KR 등 미매핑 국가는 기본 한국어

  // Accept-Language에 ko가 명시적으로 있으면 redirect 안 함
  const acceptLanguage = request.headers.get('accept-language') || '';
  if (acceptLanguage.toLowerCase().includes('ko')) return NextResponse.next();

  // 경로 보존 redirect: /blog/xxx → /{locale}/blog/xxx, /about → /{locale}/about
  // 번역이 없는 포스트는 locale 페이지가 한국어 원문을 직접 렌더링한다
  // (여기서 redirect하지 않는다 — 원본 복귀 redirect는 이 geo redirect와 루프를 만든다).
  const target = new URL(`/${targetLocale}${pathname === '/' ? '' : pathname}`, request.url);
  target.search = request.nextUrl.search;
  return NextResponse.redirect(target);
}

export const config = {
  // 모든 경로 대상 (정적 파일/next 내부는 제외). 경로별 세부는 isRedirectablePath에서 판별.
  matcher: ['/((?!api|_next|.*\\..*).*)'],
};