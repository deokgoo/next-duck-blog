import Link from '@/components/Link';
import NextImage from 'next/image';
import Reveal from '@/components/Reveal';
import { categoriesData } from '@/data/categoriesData';
import siteMetadata from '@/data/siteMetadata';
import KoreanNewsletterForm from '@/components/KoreanNewsletterForm';
import { getHomeStrings } from '@/lib/i18n/home-locale';
import type { Locale } from '@/lib/i18n/messages';
import type { Post, LocalizedPost } from '@/lib/types';
import { sortHomePosts } from '@/lib/homePosts';
import { splitHomeSections } from '@/lib/homeSections';
import { formatDate } from 'pliny/utils/formatDate';
import * as LucideIcons from 'lucide-react';

type MainProps = {
  posts: Post[];
  locale: Locale;
  featuredTags?: string[];
  description?: string;
};

/**
 * 메인 페이지 (Vercel Minimal 리디자인)
 * - ko: 전체 게시글
 * - en/jp: 번역이 있는 글만 (기존 LocaleHomePage 로직 유지)
 * 데이터/캐싱 레이어는 건드리지 않고 UI만 교체한다.
 */
export default function Main({ posts, locale, description }: MainProps) {
  const s = getHomeStrings(locale);

  // 로케일별 글 필터링 (en/jp는 번역 존재만)
  const localeFiltered: LocalizedPost[] =
    locale === 'ko'
      ? posts.map((p) => ({ ...p, _locale: 'ko', _originalTitle: p.title, _originalSummary: p.summary }))
      : posts
          .filter((p) => !!p.translations?.[locale])
          .map((p) => ({
            ...p,
            title: p.translations![locale]!.title,
            summary: p.translations![locale]!.summary,
            _locale: locale,
            _originalTitle: p.title,
            _originalSummary: p.summary,
          }));

  // pin된 글이 먼저, 그 안에서 날짜 내림차순 (메인 전용 정렬)
  const visiblePosts = sortHomePosts(localeFiltered);

  // 작가 추천(pin)과 최신 글(추천 제외)로 분할. 정렬 순서는 그대로 보존된다.
  const { recommended, latest } = splitHomeSections(visiblePosts);
  // 추천 카드 열 수는 개수에 맞춘다 (1개가 1/3 폭으로 쪼그라들지 않게).
  const recommendedGridClass =
    recommended.length >= 3
      ? 'md:grid-cols-3'
      : recommended.length === 2
        ? 'sm:grid-cols-2'
        : 'sm:max-w-xl';
  const totalPosts = visiblePosts.length;

  // 한글은 루트 라우트, en/jp는 /en, /jp 프리픽스.
  // (빈 문자열을 '/' 앞에 붙이면 '//blog/...'가 되어 프로토콜 상대 URL로 해석됨)
  const localePrefix = locale === 'ko' ? '' : `/${locale}`;

  const postHref = (p: LocalizedPost) =>
    `${localePrefix}/blog/${p.category || 'dev'}/${p.slug}`;

  return (
    <div className="bg-white text-ink dark:bg-black dark:text-gray-100">
      {/* Hero */}
      {/* 헤더 로고와 같은 왼쪽 축에 맞춘다 (가운데 정렬 + px-8 인셋 제거) */}
      <section className="relative overflow-hidden py-12 text-left md:py-20">
        {/* Subtle engineering grid & glow accent */}
        <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-60 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)] dark:opacity-40" />
        {/*solid 원+blur는 섹션 overflow-hidden 경계에서 색이 남는 채 잘려 하드 엣지가 생기므로
           투명까지 페이드하는 radial gradient로 교체 (클립 경계에서 색이 0이라 잘림이 보이지 않음) */}
        <div className="pointer-events-none absolute left-0 top-0 -translate-x-1/3 -translate-y-1/3 w-[340px] h-[340px] sm:w-[480px] sm:h-[480px] bg-[radial-gradient(circle_at_center,rgba(10,114,239,0.14),transparent_70%)] animate-pulse-glow" />

        <div className="relative max-w-3xl">
          <div className="animate-fade-in-up [animation-delay:40ms]">
            <span className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white/70 px-3 py-1 font-mono text-[11px] font-medium tracking-tight text-ink-2 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.04] dark:text-gray-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{s.overline}</span>
            </span>
          </div>

          <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-5xl md:text-6xl animate-fade-in-up [animation-delay:120ms]">
            {s.heroTitle}
            <br />
            <span className="text-accent">{s.heroTitleAccent}</span>
          </h1>

          <p className="mt-5 max-w-xl break-keep text-base text-ink-2 dark:text-gray-400 md:text-lg animate-fade-in-up [animation-delay:200ms]">
            {description || s.heroSubtitle}
          </p>

          <div className="mt-8 flex items-center gap-3 animate-fade-in-up [animation-delay:280ms]">
            <Link
              href={`${localePrefix}/blog`}
              className="group inline-flex items-center gap-1.5 rounded-md bg-ink px-4 py-2 text-sm font-medium text-white transition-all hover:bg-ink/90 hover:shadow-sm dark:bg-white dark:text-black dark:hover:bg-white/90"
            >
              <span>{s.ctaRead}</span>
              <span className="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
            </Link>
          </div>

          {/* 신뢰 한 줄 (pill) */}
          <div className="mt-6 flex flex-wrap items-center gap-2 animate-fade-in-up [animation-delay:340ms]">
            {s.trustPills.map((pill) => (
              <span
                key={pill}
                className="rounded-full border border-black/[0.08] bg-white/70 px-3 py-1 font-mono text-[11px] text-ink-2 backdrop-blur-sm dark:border-white/15 dark:bg-white/[0.04] dark:text-gray-300"
              >
                {pill}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 작가 추천 (pin된 글) */}
      {recommended.length > 0 && (
        <section className="mx-auto max-w-5xl px-8 pb-8 pt-14">
          <Reveal>
            <div className="mb-6 flex items-baseline justify-between">
              <h2 className="text-xl font-semibold tracking-[-0.02em]">{s.recommended}</h2>
              <span className="font-mono text-xs text-ink-4">{s.recommendedMeta}</span>
            </div>
          </Reveal>
          <div className={`grid grid-cols-1 gap-4 ${recommendedGridClass}`}>
            {recommended.map((post, i) => (
              <Reveal key={post.slug} delay={i * 80} y={16} className="h-full">
                <Link
                  href={postHref(post)}
                  className="group flex h-full flex-col rounded-xl bg-white p-6 shadow-v-border transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-v-card dark:bg-transparent dark:shadow-v-border-dark dark:hover:shadow-v-card-dark"
                >
                  <span
                    className="text-[11px] font-medium uppercase tracking-[0.1em] text-accent"
                  >
                    {categoriesData[post.category || 'dev']?.title || 'Development'}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold leading-snug tracking-[-0.02em] transition-colors group-hover:text-accent">
                    {post.title}
                  </h3>
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-2 dark:text-gray-400">
                    {post.summary}
                  </p>
                  <div className="mt-auto pt-5 font-mono text-xs text-ink-4">
                    {formatDate(post.createdAt || post.date, locale)}
                    {post.readingTime ? ` · ${post.readingTime.minutes} min` : ''}
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* 최신 글 (추천과 중복 없음) */}
      {(latest.length > 0 || visiblePosts.length === 0) && (
        <section
          className={`mx-auto max-w-5xl px-8 pb-14 ${recommended.length > 0 ? 'pt-8' : 'pt-14'}`}
        >
          <Reveal>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-xl font-semibold tracking-[-0.02em]">{s.recent}</h2>
              <Link
                href={`${localePrefix}/blog`}
                className="font-mono text-xs text-ink-4 transition-colors hover:text-ink dark:hover:text-white"
              >
                {s.recentMeta}
              </Link>
            </div>
          </Reveal>

          {visiblePosts.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-3">{s.noPosts}</p>
          ) : (
            <div>
              {latest.map((post, i) => (
                <Reveal key={post.slug} delay={i * 60} y={12}>
                  <Link
                    href={postHref(post)}
                    className="group flex items-baseline justify-between gap-6 border-b border-black/[0.06] py-4 dark:border-white/10"
                  >
                    <span className="min-w-0">
                      <span
                        className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-accent"
                      >
                        {categoriesData[post.category || 'dev']?.title || 'Development'}
                      </span>
                      <span className="mt-1 block text-[15px] font-medium leading-snug tracking-[-0.01em] transition-colors group-hover:text-accent">
                        {post.title}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-ink-4">
                      {formatDate(post.createdAt || post.date, locale)}
                      {post.readingTime ? ` · ${post.readingTime.minutes} min` : ''}
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Categories */}
      <section className="mx-auto max-w-5xl px-8 py-14">
        <Reveal>
          <div className="mb-6 flex items-baseline justify-between">
            <h2 className="text-xl font-semibold tracking-[-0.02em]">{s.categories}</h2>
            <span className="font-mono text-xs text-ink-4">
              {Object.keys(categoriesData).length} · {totalPosts} {s.posts}
            </span>
          </div>
        </Reveal>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {Object.entries(categoriesData).map(([key, data], i) => {
            const Icon = (LucideIcons as any)[data.icon] || LucideIcons.FileText;
            return (
              <Reveal key={key} delay={i * 70} y={14}>
                <Link
                  href={`${localePrefix}/blog/${key}`}
                  className="group relative block h-full rounded-lg bg-white p-5 shadow-v-border transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-v-card dark:bg-transparent dark:shadow-v-border-dark dark:hover:shadow-v-card-dark"
                >
                  <div
                    className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg text-white transition-transform duration-200 ease-out group-hover:scale-105"
                    style={{ backgroundColor: data.color }}
                  >
                    <Icon size={18} />
                  </div>
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] transition-colors group-hover:text-accent">
                    {data.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-2 dark:text-gray-400">
                    {data.description}
                  </p>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* About / Portfolio */}
      <section className="mx-auto max-w-5xl px-8 py-14">
        <Reveal>
          <p className="mb-5 text-xs font-medium uppercase tracking-[0.15em] text-ink-3">
            {s.about}
          </p>
        </Reveal>
        <Reveal y={20}>
          <div className="group relative flex flex-col items-start gap-6 rounded-xl bg-white p-7 shadow-v-card transition-all duration-200 hover:shadow-card dark:bg-transparent dark:shadow-v-card-dark sm:flex-row sm:items-start">
            <div className="relative shrink-0">
              <NextImage
                src={siteMetadata.image}
                alt={siteMetadata.author}
                width={64}
                height={64}
                className="h-16 w-16 rounded-full object-cover ring-2 ring-black/[0.05] transition-transform duration-300 group-hover:scale-105 dark:ring-white/10"
              />
              <span
                className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-white bg-emerald-500 dark:border-black"
                title="Online / Available"
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold tracking-[-0.02em]">{siteMetadata.author}</h3>
              <p className="mt-1 text-sm text-ink-3 dark:text-gray-400">{s.aboutRole}</p>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-2 dark:text-gray-400">
                {s.aboutBody}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {s.interests.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-black/[0.04] px-2.5 py-1 text-xs text-ink-2 transition-colors hover:bg-black/[0.08] dark:bg-white/10 dark:text-gray-400 dark:hover:bg-white/15"
                  >
                    {tag}
                  </span>
                ))}
              </div>
              {locale === 'ko' && (
                <Link
                  href="/about"
                  className="group/link mt-5 inline-flex items-center gap-1 text-sm font-medium text-ink-2 underline decoration-ink-3 underline-offset-4 transition-colors hover:text-ink dark:text-gray-400 dark:decoration-gray-600 dark:hover:text-white"
                >
                  <span>{s.aboutMore}</span>
                </Link>
              )}
            </div>
          </div>
        </Reveal>
      </section>

      {/* Newsletter */}
      <section className="mx-auto max-w-3xl px-8 py-14">
        <Reveal y={20}>
          <KoreanNewsletterForm language={locale === 'en' ? 'en' : 'ko'} />
        </Reveal>
      </section>
    </div>
  );
}
