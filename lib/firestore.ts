import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { db } from './firebaseAdmin';
import { Post, Authors, allAuthors } from './types';
import siteMetadata from '@/data/siteMetadata';

export type { Post, Authors }; // Re-export for convenience if needed, but better to import from types
export * from './types'; // Re-export everything from types

// status가 published인지 확인 (날짜 필터링 없음)
export function isPostPublishedAndReady(post: Post): boolean {
  if (post.status) {
    return post.status === 'published';
  }
  // Backwards compatibility: status가 없는 이전 포스트는 draft 필드 확인
  const isDraft = (post as any).draft;
  return isDraft !== true && String(isDraft) !== 'true';
}

// Fallback author using siteMetadata defaults
function fallbackAuthor(slug: string): Authors {
  const staticAuthor = allAuthors.find((a) => a.slug === slug);
  if (staticAuthor) return staticAuthor;

  return {
    slug,
    name: siteMetadata.author || 'Unknown',
    avatar: siteMetadata.image,
    blogTitle: siteMetadata.title,
    blogDescription: siteMetadata.description,
    socialBanner: siteMetadata.socialBanner,
  };
}

// 목록/메타 조회 전용 필드 프로젝션 (거대한 본문 content 및 translations.*.content 제외)
// - Outbound Egress 및 Data Cache 크기(Next.js 2MB 제한) 절감
export const POST_LIST_FIELDS = [
  'slug',
  'title',
  'subtitle',
  'date',
  'createdAt',
  'tags',
  'summary',
  'status',
  'draft',
  'category',
  'layout',
  'pinned',
  'pinnedAt',
  'images',
  'authors',
  'lastmod',
  'readingTime',
  'translations.en.title',
  'translations.en.summary',
  'translations.jp.title',
  'translations.jp.summary',
] as const;

// 빌드 타임(next build) 전용 프로세스 인메모리 캐시
// - 빌드 중 수십 개 정적 페이지가 generateStaticParams / generateMetadata / Page에서
//   getAllPosts / getPostBySlug / getAuthorBySlug를 반복 호출하는 중복 조회를 차단
// - 런타임(NEXT_PHASE !== 'phase-production-build')에서는 비활성화되어 기존 on-demand revalidateTag와 100% 호환
const isBuildPhase = () => process.env.NEXT_PHASE === 'phase-production-build';
let buildAllPostsPromise: Promise<Post[]> | null = null;
const buildPostBySlugCache = new Map<string, Promise<Post | null>>();
const buildAuthorBySlugCache = new Map<string, Promise<Authors>>();

// 데이터 매핑 시 images/content 필드가 없으면 기본값으로 초기화하여 타입 안정성 확보
function normalizePostData(data: any): Post {
  const post = { ...data } as Post;
  // images가 없거나 유효하지 않으면 빈 배열로 설정
  if (!post.images || (Array.isArray(post.images) && post.images.length === 0) || (typeof post.images === 'string' && post.images.trim() === '')) {
    post.images = [];
  }
  // 목록 프로젝션으로 content가 제외된 경우 빈 문자열로 정규화
  if (typeof post.content !== 'string') {
    post.content = '';
  }
  return post;
}

const fetchAllPostsCached = unstable_cache(
  async (): Promise<Post[]> => {
    if (!db) {
      console.warn('Firestore DB is not initialized. Returning empty posts.');
      return [];
    }
    try {
      const ordered = db.collection('posts').orderBy('date', 'desc');
      const query =
        typeof (ordered as any).select === 'function'
          ? ordered.select(...POST_LIST_FIELDS)
          : ordered;
      const snapshot = await query.get();
      return snapshot.docs
        .map((doc) => normalizePostData(doc.data()))
        .filter((post) => post.status !== 'deleted');
    } catch (error) {
      console.error('Error fetching all posts:', error);
      return [];
    }
  },
  ['firestore-all-posts'],
  { tags: ['posts-all'] }
);

// Pattern: cache(unstable_cache(fn)) — non-parameterized
// - Build phase: process-level in-memory memoization (1 query per build worker)
// - Runtime: React cache() single-render dedup + unstable_cache() tag-based cross-request caching
export const getAllPosts = cache(async (): Promise<Post[]> => {
  if (isBuildPhase()) {
    if (!buildAllPostsPromise) {
      buildAllPostsPromise = fetchAllPostsCached().catch((err) => {
        buildAllPostsPromise = null;
        throw err;
      });
    }
    return buildAllPostsPromise;
  }
  return fetchAllPostsCached();
});

// Pattern: cache((param) => unstable_cache(fn, [key], { tags })()) — parameterized
export const getPostBySlug = cache((slug: string): Promise<Post | null> => {
  const fetchPost = () =>
    unstable_cache(
      async (): Promise<Post | null> => {
        if (!db) return null;
        try {
          const snapshot = await db.collection('posts').where('slug', '==', slug).limit(1).get();
          if (snapshot.empty) return null;
          const post = normalizePostData(snapshot.docs[0].data());
          return post.status === 'deleted' ? null : post;
        } catch (error) {
          console.error(`Error fetching post by slug "${slug}":`, error);
          return null;
        }
      },
      [`firestore-post-${slug}`],
      { tags: [`post-${slug}`, 'posts-all'] }
    )();

  if (isBuildPhase()) {
    let pending = buildPostBySlugCache.get(slug);
    if (!pending) {
      pending = fetchPost().catch((err) => {
        buildPostBySlugCache.delete(slug);
        throw err;
      });
      buildPostBySlugCache.set(slug, pending);
    }
    return pending;
  }
  return fetchPost();
});

// 캐시 미경유 조회: admin 편집기처럼 항상 최신 상태(집필 사이클 상태 포함)가 필요한 곳에서 사용.
// CLI(studio.mjs)가 상태를 바꿔도 unstable_cache가 구データを 반환하는 문제를 회피한다.
export async function getPostBySlugUncached(slug: string): Promise<Post | null> {
  if (!db) return null;
  try {
    const snapshot = await db.collection('posts').where('slug', '==', slug).limit(1).get();
    if (snapshot.empty) return null;
    const post = normalizePostData(snapshot.docs[0].data());
    return post.status === 'deleted' ? null : post;
  } catch (error) {
    console.error(`Error fetching post by slug "${slug}" (uncached):`, error);
    return null;
  }
}

// Pattern: cache((param) => unstable_cache(fn, [key], { tags })()) — parameterized
export const getAuthorBySlug = cache((slug: string): Promise<Authors> => {
  const fetchAuthor = () =>
    unstable_cache(
      async (): Promise<Authors> => {
        if (!db) {
          return fallbackAuthor(slug);
        }
        try {
          const docRef = db.collection('authors').doc(slug);
          const docSnap = await docRef.get();
          if (!docSnap.exists) {
            return fallbackAuthor(slug);
          }
          return docSnap.data() as Authors;
        } catch (error) {
          console.error('Error fetching author from Firestore:', error);
          return fallbackAuthor(slug);
        }
      },
      [`firestore-author-${slug}`],
      { tags: [`author-${slug}`] }
    )();

  if (isBuildPhase()) {
    let pending = buildAuthorBySlugCache.get(slug);
    if (!pending) {
      pending = fetchAuthor().catch((err) => {
        buildAuthorBySlugCache.delete(slug);
        throw err;
      });
      buildAuthorBySlugCache.set(slug, pending);
    }
    return pending;
  }
  return fetchAuthor();
});

// Pattern: cache(unstable_cache(fn)) — non-parameterized
export const getAllTags = cache(
  unstable_cache(
    async (): Promise<Record<string, number>> => {
      try {
        const posts = await getAllPosts();

        // 대소문자 정규화: 첫 등장한 표기를 canonical로 사용하는 단순 O(n) 집계
        const canonicalMap = new Map<string, string>(); // lowercase key → display tag
        const tagCount: Record<string, number> = {}; // display tag → count

        posts.forEach((post) => {
          if (!isPostPublishedAndReady(post)) return;
          const tags = Array.isArray(post.tags) ? post.tags : [];
          tags.forEach((tag) => {
            if (typeof tag !== 'string') return;
            const raw = tag.trim();
            if (!raw) return;
            const key = raw.toLowerCase();
            if (!canonicalMap.has(key)) {
              canonicalMap.set(key, raw);
            }
            // canonicalMap의 display tag 기준으로 단일 키에 통합
            const display = canonicalMap.get(key)!;
            tagCount[display] = (tagCount[display] || 0) + 1;
          });
        });

        return tagCount;
      } catch (error) {
        console.error('Error fetching all tags:', error);
        return {};
      }
    },
    ['firestore-all-tags'],
    { tags: ['tags-all'] }
  )
);

// Pattern: cache((param) => unstable_cache(fn, [key], { tags })()) — parameterized
export const getTagsByCategory = cache((category: string) =>
  unstable_cache(
    async (): Promise<Record<string, number>> => {
      try {
        const posts = await getAllPosts();
        const tagCount: Record<string, number> = {};

        posts.forEach((post) => {
          if (!isPostPublishedAndReady(post)) return;
          if ((post.category || 'dev') !== category) return;
          post.tags.forEach((tag) => {
            const formattedTag = tag.trim();
            tagCount[formattedTag] = (tagCount[formattedTag] || 0) + 1;
          });
        });

        return tagCount;
      } catch (error) {
        console.error(`Error fetching tags for category "${category}":`, error);
        return {};
      }
    },
    [`firestore-tags-${category}`],
    { tags: [`tags-${category}`, 'tags-all'] }
  )()
);

export async function updateAuthor(slug: string, data: Partial<Authors>): Promise<void> {
  if (!db) {
    throw new Error('Firestore DB is not initialized.');
  }
  const docRef = db.collection('authors').doc(slug);
  await docRef.set(data, { merge: true });
}
