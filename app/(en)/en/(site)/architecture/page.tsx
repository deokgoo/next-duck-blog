import { genPageMetadata } from 'app/seo';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'Architecture',
  path: '/en/architecture',
  locale: 'en_US',
});

export { default } from '@/app/(ko)/(site)/architecture/page';
