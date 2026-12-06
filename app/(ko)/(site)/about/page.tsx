import { genPageMetadata } from 'app/seo';
import { AboutPage } from '@/app/_locale/about-page';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'About',
  path: '/about',
  description: 'Duck Blog을 운영하는 개발자 소개입니다.',
});

export default function Page() {
  return <AboutPage mdxFilename="default.mdx" />;
}