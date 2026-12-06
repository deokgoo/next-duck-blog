import { LocaleBlogIndexPage } from '@/app/_locale/blog-index-page';
import { genPageMetadata, blogIndexHreflang } from 'app/seo';

export const revalidate = false; // 온디맨드 revalidatePath()로 갱신

export const metadata = genPageMetadata({
  title: 'Blog',
  path: '/en/blog',
  description: 'Translated engineering notes and web architecture deep dives.',
  locale: 'en_US',
  languages: blogIndexHreflang(),
});

export default function EnBlogIndexPage() {
  return <LocaleBlogIndexPage locale="en" />;
}
