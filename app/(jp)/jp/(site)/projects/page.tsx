import { genPageMetadata } from 'app/seo';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'Projects',
  path: '/jp/projects',
  locale: 'ja_JP',
});

export { default } from '@/app/(ko)/(site)/projects/page';
