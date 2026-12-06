import siteMetadata from '@/data/siteMetadata';
import { getAllPosts, isPostPublishedAndReady } from '@/lib/firestore';
import { MetadataRoute } from 'next';
import { blogIndexHreflang } from './seo';

export const revalidate = 3600; // 1시간 캐시 (IndexNow 알림과 연동하여 최신 콘텐츠 반영)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = siteMetadata.siteUrl;
  const cleanSlug = (slug: string) => slug.trim();

  // 기본 라우트 (높은 우선순위)
  // /search는 noindex 페이지라 sitemap에 포함하지 않는다
  const routes = ['', 'blog', 'projects', 'about', 'architecture'].map((route) => ({
    url: `${siteUrl}/${cleanSlug(route)}`,
    lastModified: new Date().toISOString().split('T')[0],
    changeFrequency: 'daily' as const,
    priority: 1.0,
    // ko 블로그 인덱스도 en/jp 인덱스와 hreflang 상호 연결
    ...(route === 'blog' && { alternates: { languages: blogIndexHreflang() } }),
  }));

  // 5대 핵심 엔지니어링 카테고리 허브 페이지 (우선순위 0.9)
  const categories = ['architecture', 'ai', 'web', 'career', 'study'];
  const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => {
    const koUrl = `${siteUrl}/blog/${cat}`;
    const catHreflang = {
      ko: koUrl,
      en: `${siteUrl}/en/blog/${cat}`,
      ja: `${siteUrl}/jp/blog/${cat}`,
      'x-default': koUrl,
    };
    return {
      url: koUrl,
      lastModified: new Date().toISOString().split('T')[0],
      changeFrequency: 'weekly' as const,
      priority: 0.9,
      alternates: { languages: catHreflang },
    };
  });

  // EN/JP 카테고리 허브 페이지
  const localeCategoryRoutes: MetadataRoute.Sitemap = [];
  for (const cat of categories) {
    const koUrl = `${siteUrl}/blog/${cat}`;
    const catHreflang = {
      ko: koUrl,
      en: `${siteUrl}/en/blog/${cat}`,
      ja: `${siteUrl}/jp/blog/${cat}`,
      'x-default': koUrl,
    };
    localeCategoryRoutes.push(
      {
        url: `${siteUrl}/en/blog/${cat}`,
        lastModified: new Date().toISOString().split('T')[0],
        changeFrequency: 'weekly' as const,
        priority: 0.7,
        alternates: { languages: catHreflang },
      },
      {
        url: `${siteUrl}/jp/blog/${cat}`,
        lastModified: new Date().toISOString().split('T')[0],
        changeFrequency: 'weekly' as const,
        priority: 0.7,
        alternates: { languages: catHreflang },
      }
    );
  }

  // EN/JP 블로그 인덱스 허브 — ko 인덱스와 hreflang으로 상호 연결
  const localeIndexRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/en/blog`,
      lastModified: new Date().toISOString().split('T')[0],
      changeFrequency: 'weekly' as const,
      priority: 0.8,
      alternates: { languages: blogIndexHreflang() },
    },
    {
      url: `${siteUrl}/jp/blog`,
      lastModified: new Date().toISOString().split('T')[0],
      changeFrequency: 'weekly' as const,
      priority: 0.8,
      alternates: { languages: blogIndexHreflang() },
    },
  ];

  // EN/JP 홈 페이지 — 홈 3개 언어는 hreflang으로 연결
  const homeHreflang = {
    ko: siteUrl,
    en: `${siteUrl}/en`,
    ja: `${siteUrl}/jp`,
    'x-default': siteUrl,
  };

  const localeRoutes = [
    {
      url: `${siteUrl}/en`,
      lastModified: new Date().toISOString().split('T')[0],
      changeFrequency: 'daily' as const,
      priority: 0.8,
      alternates: { languages: homeHreflang },
    },
    {
      url: `${siteUrl}/jp`,
      lastModified: new Date().toISOString().split('T')[0],
      changeFrequency: 'daily' as const,
      priority: 0.8,
      alternates: { languages: homeHreflang },
    },
  ];

  const allBlogs = await getAllPosts();
  const publishedPosts = allBlogs.filter(isPostPublishedAndReady);

  // KR 블로그 포스트 — 번역본이 있으면 hreflang 포함
  const blogRoutes: MetadataRoute.Sitemap = publishedPosts.map((post) => {
    const category = post.category || 'dev';
    const slug = cleanSlug(post.slug);
    const koUrl = `${siteUrl}/blog/${category}/${slug}`;
    const hasEn = !!post.translations?.en;
    const hasJp = !!post.translations?.jp;

    return {
      url: koUrl,
      lastModified: new Date(post.lastmod || post.date).toISOString(),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
      alternates: {
        languages: {
          ko: koUrl,
          ...(hasEn && { en: `${siteUrl}/en/blog/${category}/${slug}` }),
          ...(hasJp && { ja: `${siteUrl}/jp/blog/${category}/${slug}` }),
          'x-default': koUrl,
        },
      },
    };
  });

  // EN/JP 번역 포스트 (translations 필드가 있는 것만)
  const localePostRoutes: MetadataRoute.Sitemap = [];
  for (const post of publishedPosts) {
    const category = post.category || 'dev';
    const slug = cleanSlug(post.slug);
    const lastMod = new Date(post.lastmod || post.date).toISOString();
    const koUrl = `${siteUrl}/blog/${category}/${slug}`;
    const hasEn = !!post.translations?.en;
    const hasJp = !!post.translations?.jp;

    const languages = {
      ko: koUrl,
      ...(hasEn && { en: `${siteUrl}/en/blog/${category}/${slug}` }),
      ...(hasJp && { ja: `${siteUrl}/jp/blog/${category}/${slug}` }),
      'x-default': koUrl,
    };

    if (hasEn) {
      localePostRoutes.push({
        url: `${siteUrl}/en/blog/${category}/${slug}`,
        lastModified: lastMod,
        changeFrequency: 'monthly',
        priority: 0.6,
        alternates: { languages },
      });
    }
    if (hasJp) {
      localePostRoutes.push({
        url: `${siteUrl}/jp/blog/${category}/${slug}`,
        lastModified: lastMod,
        changeFrequency: 'monthly',
        priority: 0.6,
        alternates: { languages },
      });
    }
  }

  return [
    ...routes,
    ...categoryRoutes,
    ...localeIndexRoutes,
    ...localeRoutes,
    ...localeCategoryRoutes,
    ...blogRoutes,
    ...localePostRoutes,
  ] as MetadataRoute.Sitemap;
}
