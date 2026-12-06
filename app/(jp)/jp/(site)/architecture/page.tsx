import { genPageMetadata } from 'app/seo';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'Architecture',
  path: '/jp/architecture',
  locale: 'ja_JP',
});

export { default } from '@/app/(ko)/(site)/architecture/page';
