import 'css/prism.css';
import 'katex/dist/katex.css';

import { components } from '@/components/MDXComponents';
import { MDXRemote } from 'next-mdx-remote/rsc';
import {
  getAllPosts,
  getPostBySlug,
  getAuthorBySlug,
  isPostPublishedAndReady,
} from '@/lib/firestore';
import { sortPosts, coreContent, allAuthors } from '@/lib/types';
import { getRelatedPosts } from '@/lib/related';
import type { Authors } from '@/lib/types';
import PostSimple from '@/layouts/PostSimple';
import PostLayout from '@/layouts/PostLayout';
import { resolveOgImage } from '@/lib/resolveOgImage';
import PostBanner from '@/layouts/PostBanner';
import PostModern from '@/layouts/PostModern';
import { Metadata } from 'next';
import siteMetadata from '@/data/siteMetadata';
import { notFound } from 'next/navigation';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkSmartypants from 'remark-smartypants';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeKatex from 'rehype-katex';
import rehypePrismPlus from 'rehype-prism-plus';

const defaultLayout = 'PostLayout';
const layouts = {
  PostSimple,
  PostLayout,
  PostBanner,
  PostModern,
};

export async function generateMetadata(props: {
  params: Promise<{ category: string; slug: string[] }>;
}): Promise<Metadata | undefined> {
  const params = await props.params;
  const category = decodeURI(params.category);
  const slug = decodeURI(params.slug.join('/'));

  // SEO Redirect Fallback Check
  const posts = await getAllPosts();
  const validSet = new Set(posts.map((p) => p.category || 'dev'));
  ['architecture', 'ai', 'web', 'career', 'study', 'dev'].forEach((c) => validSet.add(c));
  const VALID_CATEGORIES = Array.from(validSet);

  const isOldRoute = !VALID_CATEGORIES.includes(category);
  const postSlugToFind = isOldRoute ? `${category}/${slug}` : slug;

  const post = await getPostBySlug(postSlugToFind);

  if (!post || !isPostPublishedAndReady(post) || isOldRoute) {
    return;
  }
  const authorList = post?.authors || ['default'];
  const authorDetails = await Promise.all(
    authorList.map(async (authorSlug) => {
      const authorResults = await getAuthorBySlug(authorSlug);
      return coreContent(
        (authorResults || allAuthors.find((p) => p.slug === authorSlug) || allAuthors[0]) as Authors
      );
    })
  );
  if (!post) {
    return;
  }

  const publishedAt = new Date(post.date).toISOString();
  const modifiedAt = new Date(post.lastmod || post.date).toISOString();
  const authors = authorDetails.map((author) => author.name);
  const resolved = resolveOgImage(post) ?? siteMetadata.socialBanner;
  const ogImages = [
    {
      url: resolved.includes('http') ? resolved : siteMetadata.siteUrl + resolved,
    },
  ];
  const postUrl = `${siteMetadata.siteUrl}/blog/${category}/${slug}`;
  const hasEn = !!post.translations?.en;
  const hasJp = !!post.translations?.jp;

  return {
    title: post.title,
    description: post.summary,
    alternates: {
      canonical: postUrl,
      languages: {
        ko: postUrl,
        ...(hasEn && { en: `${siteMetadata.siteUrl}/en/blog/${category}/${slug}` }),
        ...(hasJp && { ja: `${siteMetadata.siteUrl}/jp/blog/${category}/${slug}` }),
        'x-default': postUrl,
      },
    },
    openGraph: {
      title: post.title,
      description: post.summary,
      siteName: siteMetadata.title,
      locale: 'ko_KR',
      type: 'article',
      publishedTime: publishedAt,
      modifiedTime: modifiedAt,
      url: postUrl,
      images: ogImages,
      authors: authors.length > 0 ? authors : [siteMetadata.author],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.summary,
      images: [resolved.includes('http') ? resolved : siteMetadata.socialBanner],
    },
  };
}
export async function generateStaticParams() {
  const posts = (await getAllPosts()).filter(isPostPublishedAndReady);
  return posts.map((post) => ({
    category: post.category || 'dev',
    slug: post.slug.split('/'),
  }));
}

export const revalidate = false; // 영구 캐시 — revalidatePath()로 온디맨드 갱신 전용

export default async function Page(props: {
  params: Promise<{ category: string; slug: string[] }>;
}) {
  const params = await props.params;
  const category = decodeURI(params.category);
  const slug = decodeURI(params.slug.join('/'));

  const posts = await getAllPosts();
  const validSet = new Set(posts.map((p) => p.category || 'dev'));
  ['architecture', 'ai', 'web', 'career', 'study', 'dev', 'travel', 'hobby', 'life'].forEach((c) => validSet.add(c));
  const VALID_CATEGORIES = Array.from(validSet);

  const isOldRoute = !VALID_CATEGORIES.includes(category);
  const postSlugToFind = isOldRoute ? `${category}/${slug}` : slug;

  // 해당 포스트를 직접 조회 (slug 기반)
  const postItem = await getPostBySlug(postSlugToFind);
  if (!postItem || postItem.status === 'deleted') {
    return notFound();
  }

  // SEO 308 Redirect for Old URLs
  if (isOldRoute) {
    const redirectCategory = postItem.category || 'dev';
    const { redirect } = await import('next/navigation');
    redirect(`/blog/${redirectCategory}/${postSlugToFind}`, 'replace' as any); // Replace forces Next 14+ 308 permanent redirect automatically if outside try-catch, but standard is redirect(url, 'replace') or permanentRedirect. We use simple redirect for edge safety or permanentRedirect if imported. Next.js permanentRedirect does 308.
  }

  // prev/next 계산을 위해 카테고리 내 포스트 목록 조회
  const allPosts = (await getAllPosts())
    .filter(isPostPublishedAndReady)
    .filter((p) => (p.category || 'dev') === category);

  const sortedCoreContents = sortPosts(allPosts);
  const postIndex = sortedCoreContents.findIndex((p) => p.slug === slug);

  const prevItem = postIndex >= 0 ? sortedCoreContents[postIndex + 1] : undefined;
  const nextItem = postIndex >= 0 ? sortedCoreContents[postIndex - 1] : undefined;

  // Add path to prev/next for layout compatibility
  const prev = prevItem ? { ...prevItem, path: `blog/${category}/${prevItem.slug}` } : undefined;
  const next = nextItem ? { ...nextItem, path: `blog/${category}/${nextItem.slug}` } : undefined;

  // Add readingTime to post
  const wordCount = postItem.content.split(/\s+/gu).length;
  const readingTime = { minutes: Math.ceil(wordCount / 200) };
  const post = { ...postItem, readingTime };

  const authorList = post?.authors || ['default'];
  const authorDetails = await Promise.all(
    authorList.map(async (authorSlug) => {
      const authorResults = await getAuthorBySlug(authorSlug);
      // fallback if Firestore returns null and mock isn't found
      return coreContent(
        (authorResults || allAuthors.find((a) => a.slug === authorSlug) || allAuthors[0]) as Authors
      );
    })
  );
  const mainContent = coreContent(post);

  // 관련 포스트: 전체 발행 포스트에서 카테고리/태그 기반 매칭
  const allPublished = (await getAllPosts()).filter(isPostPublishedAndReady);
  const relatedPosts = getRelatedPosts(post, allPublished, 3);

  const postUrl = `${siteMetadata.siteUrl}/blog/${category}/${slug}`;

  const ogImageUrl = (() => {
    const resolved = resolveOgImage(post) ?? siteMetadata.socialBanner;
    return resolved.includes('http') ? resolved : `${siteMetadata.siteUrl}${resolved}`;
  })();

  // Structured Data (JSON-LD) — Google 리치 결과(기사 카드 + 브레드크럼)용
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      datePublished: new Date(post.date).toISOString(),
      dateModified: new Date(post.lastmod || post.date).toISOString(),
      description: post.summary,
      url: postUrl,
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': postUrl,
      },
      image: ogImageUrl,
      publisher: {
        '@type': 'Person',
        name: siteMetadata.author,
      },
      author: authorDetails.map((author) => ({
        '@type': 'Person',
        name: author.name,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '홈',
          item: siteMetadata.siteUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: category.charAt(0).toUpperCase() + category.slice(1),
          item: `${siteMetadata.siteUrl}/blog/${category}`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: post.title,
          item: postUrl,
        },
      ],
    },
  ];

  const Layout = layouts[post.layout || defaultLayout];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Layout content={mainContent} authorDetails={authorDetails} next={next} prev={prev} relatedPosts={relatedPosts}>
        <MDXRemote
          source={post.content}
          components={components}
          options={{
            mdxOptions: {
              remarkPlugins: [remarkGfm, remarkMath, [remarkSmartypants, { dashes: false }]],
              rehypePlugins: [
                rehypeSlug,
                rehypeAutolinkHeadings,
                rehypeKatex,
                [rehypePrismPlus, { ignoreMissing: true }],
              ],
            },
          }}
        />
      </Layout>
    </>
  );
}
