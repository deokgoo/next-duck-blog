import ListLayout from '@/layouts/ListLayoutWithTags';
import { allCoreContent, sortPosts } from '@/lib/types';
import { getAllPosts, isPostPublishedAndReady } from '@/lib/firestore';

type SupportedLocale = 'en' | 'jp';

// 로케일별 인덱스 제목 (ListLayout 헤더에 노출)
const INDEX_TITLES: Record<SupportedLocale, string> = {
  en: 'All Posts',
  jp: '記事一覧',
};

/**
 * 로케일 블로그 인덱스(/en/blog, /jp/blog) 공용 페이지.
 * 번역본(translations[locale])이 있는 포스트만 노출한다.
 */
export async function LocaleBlogIndexPage({ locale }: { locale: SupportedLocale }) {
  const allPosts = (await getAllPosts()).filter(isPostPublishedAndReady);

  const localePosts = allPosts
    .filter((p) => !!p.translations?.[locale])
    .map((p) => ({
      ...p,
      title: p.translations![locale]!.title,
      summary: p.translations![locale]!.summary,
    }));

  const sortedPosts = sortPosts(localePosts);

  const tagCounts: Record<string, number> = {};
  localePosts.forEach((p) => {
    p.tags?.forEach((tag) => {
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
    });
  });

  return (
    <ListLayout
      posts={allCoreContent(sortedPosts)}
      title={INDEX_TITLES[locale]}
      tags={tagCounts}
    />
  );
}