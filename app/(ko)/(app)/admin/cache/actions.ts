'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { getAllPosts, getPostBySlug } from '@/lib/firestore';
import { revalidateOnPostUpdate } from '@/lib/revalidation';

export type RevalidateResult = {
  ok: boolean;
  message: string;
  details: string[];
};

export async function revalidateAll(): Promise<RevalidateResult> {
  const details: string[] = [];
  try {
    // Data Cache
    revalidateTag('posts-all', 'max');
    revalidateTag('tags-all', 'max');
    revalidateTag('author-default', 'max');
    details.push('태그: posts-all, tags-all, author-default');

    // 카테고리별 태그
    const posts = await getAllPosts();
    const categories = Array.from(new Set(posts.map((p) => p.category || 'dev')));
    categories.forEach((cat) => {
      revalidateTag(`tags-${cat}`, 'max');
    });
    details.push(`카테고리 태그: ${categories.map((c) => `tags-${c}`).join(', ')}`);

    // Full Route Cache
    revalidatePath('/', 'layout');
    details.push('경로: / (layout — 전체 트리 무효화)');

    return { ok: true, message: '전체 캐시가 초기화됐습니다.', details };
  } catch (error) {
    return { ok: false, message: `오류 발생: ${String(error)}`, details };
  }
}

export async function revalidatePost(slug: string): Promise<RevalidateResult> {
  const details: string[] = [];
  try {
    const post = await getPostBySlug(slug);
    if (!post) {
      return { ok: false, message: `포스트를 찾을 수 없습니다: ${slug}`, details };
    }
    revalidateOnPostUpdate({
      slug: post.slug,
      category: post.category || 'dev',
      tags: post.tags,
      translations: post.translations ?? null,
    });
    details.push(`태그: post-${post.slug}, posts-all, tags-all, tags-${post.category}`);
    details.push(`경로: /blog/${post.category}/${post.slug} + ko/en/jp 홈·목록·태그 페이지`);
    if (post.translations?.en) details.push(`locale: /en/blog/${post.category}/${post.slug}`);
    if (post.translations?.jp) details.push(`locale: /jp/blog/${post.category}/${post.slug}`);
    return { ok: true, message: `'${post.slug}' 캐시가 정밀 무효화됐습니다.`, details };
  } catch (error) {
    return { ok: false, message: `오류 발생: ${String(error)}`, details };
  }
}

export async function revalidatePosts(): Promise<RevalidateResult> {
  const details: string[] = [];
  try {
    revalidateTag('posts-all', 'max');
    details.push('태그: posts-all');

    revalidatePath('/');
    revalidatePath('/blog');
    details.push('경로: /, /blog');

    return { ok: true, message: '포스트 캐시가 초기화됐습니다.', details };
  } catch (error) {
    return { ok: false, message: `오류 발생: ${String(error)}`, details };
  }
}

export async function revalidateTags(): Promise<RevalidateResult> {
  const details: string[] = [];
  try {
    revalidateTag('tags-all', 'max');
    details.push('태그: tags-all');

    const posts = await getAllPosts();
    const categories = Array.from(new Set(posts.map((p) => p.category || 'dev')));
    categories.forEach((cat) => revalidateTag(`tags-${cat}`, 'max'));
    details.push(`카테고리 태그: ${categories.map((c) => `tags-${c}`).join(', ')}`);

    return { ok: true, message: '태그 캐시가 초기화됐습니다.', details };
  } catch (error) {
    return { ok: false, message: `오류 발생: ${String(error)}`, details };
  }
}

export async function revalidateAuthor(): Promise<RevalidateResult> {
  const details: string[] = [];
  try {
    revalidateTag('author-default', 'max');
    details.push('태그: author-default');

    revalidatePath('/about');
    revalidatePath('/');
    details.push('경로: /about, /');

    return { ok: true, message: '저자 캐시가 초기화됐습니다.', details };
  } catch (error) {
    return { ok: false, message: `오류 발생: ${String(error)}`, details };
  }
}
