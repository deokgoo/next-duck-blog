import { genPageMetadata } from 'app/seo';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'Privacy Policy',
  path: '/en/privacy-policies',
  locale: 'en_US',
});

export { default } from '@/app/(ko)/(site)/privacy-policies/page';
