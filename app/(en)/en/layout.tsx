import RootShell, { generateRootMetadata } from '@/app/_root-shell';

export const revalidate = false; // 수동 캐시 무효화만 사용

export const generateMetadata = generateRootMetadata;

export default function EnRootLayout({ children }: { children: React.ReactNode }) {
  return <RootShell lang="en">{children}</RootShell>;
}
