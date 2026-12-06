import { genPageMetadata } from 'app/seo';
import { AboutPage } from '@/app/_locale/about-page';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'About',
  path: '/jp/about',
  locale: 'ja_JP',
});

export default function Page() {
  return <AboutPage mdxFilename="default.jp.mdx" />;
}