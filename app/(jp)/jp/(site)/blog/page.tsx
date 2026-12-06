import { LocaleBlogIndexPage } from '@/app/_locale/blog-index-page';
import { genPageMetadata, blogIndexHreflang } from 'app/seo';

export const revalidate = false; // 온디맨드 revalidatePath()로 갱신

export const metadata = genPageMetadata({
  title: 'ブログ',
  path: '/jp/blog',
  description: '翻訳されたエンジニアリングノートとWebアーキテクチャの深掘り.',
  locale: 'ja_JP',
  languages: blogIndexHreflang(),
});

export default function JpBlogIndexPage() {
  return <LocaleBlogIndexPage locale="jp" />;
}
