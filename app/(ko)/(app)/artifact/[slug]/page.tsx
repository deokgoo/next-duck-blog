import type { Metadata } from 'next';
import ArtifactViewerClient from './ArtifactViewerClient';

export const metadata: Metadata = {
  title: '아티팩트',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ArtifactViewerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ArtifactViewerClient slug={slug} />;
}