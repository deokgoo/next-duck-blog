import { genPageMetadata } from 'app/seo';

export const revalidate = false;

export const metadata = genPageMetadata({
  title: 'Projects',
  path: '/en/projects',
  locale: 'en_US',
});

export { default } from '@/app/(ko)/(site)/projects/page';
