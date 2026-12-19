import { revalidatePath, revalidateTag } from 'next/cache';
import { PostTranslations } from '@/lib/types';

export interface RevalidatePostOptions {
  slug: string;
  category: string;
  tags?: string[];
  previousSlug?: string;
  previousCategory?: string;
  previousTags?: string[];
  translations?: PostTranslations | null;
}

/**
 * 홈 페이지 라우트 무효화.
 * ko('/') + en/jp 홈이 모두 revalidate=false(영구 캐시)라
 * 온디맨드 갱신 시 3개 라우트를 함께 무효화해야 한다.
 */
export function revalidateHomeRoutes(): void {
  revalidatePath('/');
  revalidatePath('/en');
  revalidatePath('/jp');
}

export function revalidateOnPostCreate(options: RevalidatePostOptions): void {
  try {
    // Data Cache invalidation
    revalidateTag('posts-all', 'max');
    revalidateTag('tags-all', 'max');
    revalidateTag(`tags-${options.category}`, 'max');

    // Full Route Cache invalidation
    revalidateHomeRoutes();
    revalidatePath('/blog');
    revalidatePath(`/blog/${options.category}`);
    revalidatePath(`/${options.category}`);
    revalidatePath(`/blog/${options.category}/${options.slug}`);

    // locale revalidation (en/jp)
    if (options.translations?.en) {
      revalidatePath(`/en/blog/${options.category}/${options.slug}`);
    }
    if (options.translations?.jp) {
      revalidatePath(`/jp/blog/${options.category}/${options.slug}`);
    }

    // Tag pages
    options.tags?.forEach((tag) => {
      revalidatePath(`/${options.category}/tag/${tag}`);
    });
  } catch (error) {
    console.error('[Revalidation] Post create failed:', error);
  }
}

export function revalidateOnPostUpdate(options: RevalidatePostOptions): void {
  try {
    // Data Cache invalidation
    revalidateTag(`post-${options.slug}`, 'max');
    revalidateTag('posts-all', 'max');
    revalidateTag('tags-all', 'max');
    revalidateTag(`tags-${options.category}`, 'max');

    // Full Route Cache invalidation
    revalidatePath(`/blog/${options.category}/${options.slug}`);
    revalidateHomeRoutes();
    revalidatePath('/blog');
    revalidatePath(`/blog/${options.category}`);
    revalidatePath(`/${options.category}`);

    // Category change handling: 옛 카테고리의 포스트 경로(ko/en/jp)까지 무효화한다.
    // 포스트 페이지가 영구 캐시라 카테고리 변경+draft 전환 시 옛 URL에 공개본이 남는다.
    if (options.previousCategory && options.previousCategory !== options.category) {
      revalidateTag(`tags-${options.previousCategory}`, 'max');
      revalidatePath(`/blog/${options.previousCategory}`);
      revalidatePath(`/${options.previousCategory}`);
      revalidatePath(`/blog/${options.previousCategory}/${options.slug}`);
      revalidatePath(`/en/blog/${options.previousCategory}/${options.slug}`);
      revalidatePath(`/jp/blog/${options.previousCategory}/${options.slug}`);
    }

    // Slug change handling
    if (options.previousSlug && options.previousSlug !== options.slug) {
      revalidateTag(`post-${options.previousSlug}`, 'max');
      revalidatePath(`/blog/${options.category}/${options.previousSlug}`);
    }

    // locale revalidation (en/jp)
    if (options.translations?.en) {
      revalidatePath(`/en/blog/${options.category}/${options.slug}`);
    }
    if (options.translations?.jp) {
      revalidatePath(`/jp/blog/${options.category}/${options.slug}`);
    }

    // Tag pages: 이전∪새 태그를 새/옛 카테고리 양쪽에서 무효화 (제거된 태그 페이지 잔존 방지)
    const allTags = Array.from(new Set([...(options.previousTags ?? []), ...(options.tags ?? [])]));
    const tagCategories = Array.from(
      new Set([options.category, options.previousCategory].filter(Boolean) as string[])
    );
    allTags.forEach((tag) => {
      tagCategories.forEach((category) => {
        revalidatePath(`/${category}/tag/${tag}`);
      });
    });
  } catch (error) {
    console.error('[Revalidation] Post update failed:', error);
  }
}

export function revalidateOnPostDelete(options: RevalidatePostOptions): void {
  try {
    // Data Cache invalidation
    revalidateTag(`post-${options.slug}`, 'max');
    revalidateTag('posts-all', 'max');
    revalidateTag('tags-all', 'max');
    revalidateTag(`tags-${options.category}`, 'max');

    // Full Route Cache invalidation
    revalidatePath(`/blog/${options.category}/${options.slug}`);
    revalidateHomeRoutes();
    revalidatePath('/blog');
    revalidatePath(`/blog/${options.category}`);
    revalidatePath(`/${options.category}`);

    // Tag pages
    options.tags?.forEach((tag) => {
      revalidatePath(`/${options.category}/tag/${tag}`);
    });
  } catch (error) {
    console.error('[Revalidation] Post delete failed:', error);
  }
}

export function revalidateOnAuthorUpdate(slug: string): void {
  try {
    revalidateTag(`author-${slug}`, 'max');
    revalidatePath('/about');
    revalidateHomeRoutes();
  } catch (error) {
    console.error('[Revalidation] Author update failed:', error);
  }
}
