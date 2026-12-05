import { genPageMetadata } from 'app/seo';
import { AboutPage } from '@/app/_locale/about-page';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'About',
  path: '/en/about',
  locale: 'en_US',
});

export default function Page() {
  return <AboutPage mdxFilename="default.en.mdx" />;
}