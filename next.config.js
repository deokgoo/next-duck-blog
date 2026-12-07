const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

const fs = require('fs');
const path = require('path');

const ContentSecurityPolicy = `
  default-src 'self';
  script-src 'self' 'unsafe-eval' 'unsafe-inline' analytics.umami.is cloud.umami.is https://www.googletagmanager.com https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://apis.google.com https://www.gstatic.com https://fundingchoicesmessages.google.com https://ep2.adtrafficquality.google https://vercel.live https://unpkg.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://esm.sh https://static.cloudflareinsights.com;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com;
  img-src * blob: data:;
  media-src *.s3.amazonaws.com;
  connect-src * https://*.googleapis.com https://*.google.com https://*.firebaseio.com https://*.firebase.com;
  font-src 'self' https://fonts.gstatic.com;
  frame-src https://www.google.com https://www.youtube.com https://youtube.com https://tpc.googlesyndication.com https://googleads.g.doubleclick.net https://apis.google.com https://*.firebaseapp.com https://ep2.adtrafficquality.google https://vercel.live;
`;

const securityHeaders = [
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
  {
    key: 'Content-Security-Policy',
    value: ContentSecurityPolicy.replace(/\n/g, ''),
  },
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Referrer-Policy
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Frame-Options
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-Content-Type-Options
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-DNS-Prefetch-Control
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on',
  },
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Strict-Transport-Security
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains; preload',
  },
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Permissions-Policy
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
];

// 구형 슬러그 중복 정리: 구형 URL → 신규 URL 308 리다이렉트 매핑
// scripts/fix-slug-duplicates.mjs가 생성한 data/slug-redirects.json을 읽어 사용
function loadSlugRedirects() {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(__dirname, 'data', 'slug-redirects.json'), 'utf8')
    );
  } catch {
    return [];
  }
}

module.exports = withBundleAnalyzer({
  reactStrictMode: true,
  pageExtensions: ['ts', 'tsx', 'js', 'jsx', 'md', 'mdx'],
  outputFileTracingRoot: __dirname,
  // Next.js 16+ Turbopack: SVG를 React 컴포넌트로 import할 수 있도록 설정
  turbopack: {
    rules: {
      '*.svg': {
        loaders: ['@svgr/webpack'],
        as: '*.js',
      },
    },
  },
  images: {
    deviceSizes: [320, 420, 768, 1024, 1040, 1200, 1440],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384, 512, 768, 1040],
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'picsum.photos' },
      { protocol: 'https', hostname: 'media.giphy.com' },
      { protocol: 'https', hostname: 'i.giphy.com' },
      { protocol: 'https', hostname: 'storage.googleapis.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  async redirects() {
    // Next.js 16+는 redirect별 permanent 필드를 필수로 요구한다 (308)
    return loadSlugRedirects().map((r) => ({ ...r, permanent: true }));
  },
  async rewrites() {
    return [
      {
        // Google Search Console HTML 검증 파일을 API로 처리
        // 환경변수 GOOGLE_SITE_VERIFICATION_ID 설정 시 자동 동작
        source: '/:googlefile(google[a-z0-9]+\\.html)',
        destination: '/api/google-site-verification',
      },
      {
        // IndexNow API 키 검증 파일을 API로 처리
        // 환경변수 INDEXNOW_API_KEY 설정 시 자동 동작
        source: '/:keyfile([a-zA-Z0-9]+\\.txt)',
        destination: '/api/indexnow-key',
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
  webpack: (config) => {
    config.module.rules.push({
      test: /\.svg$/,
      use: ['@svgr/webpack'],
    });
    return config;
  },
});
