import RootShell, { generateRootMetadata } from '@/app/_root-shell';

export const revalidate = false; // 수동 캐시 무효화만 사용

export const generateMetadata = generateRootMetadata;

export default function JpRootLayout({ children }: { children: React.ReactNode }) {
  return <RootShell lang="ja">{children}</RootShell>;
}
