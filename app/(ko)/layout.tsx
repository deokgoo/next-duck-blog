import RootShell, { generateRootMetadata } from '@/app/_root-shell';
import siteMetadata from '@/data/siteMetadata';

export const revalidate = false; // 수동 캐시 무효화만 사용

export const generateMetadata = generateRootMetadata;

export default function KoRootLayout({ children }: { children: React.ReactNode }) {
  return <RootShell lang={siteMetadata.language}>{children}</RootShell>;
}
