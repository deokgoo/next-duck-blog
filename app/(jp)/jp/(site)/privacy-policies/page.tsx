import { genPageMetadata } from 'app/seo';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'Privacy Policy',
  path: '/jp/privacy-policies',
  locale: 'ja_JP',
});

export { default } from '@/app/(ko)/(site)/privacy-policies/page';
