import type { Metadata } from 'next';
import { db } from '@/lib/firebaseAdmin';
import { ARTIFACTS_COLLECTION } from '@/lib/artifacts';
import ArtifactViewerClient from './ArtifactViewerClient';

const SITE_URL = 'https://duckblog.dev';

// SSR 메타: summary/description → og 태그 (공개 아티팩트만, 실패해도 본문 렌더에 영향 없음)
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const doc = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();
    if (!doc.exists) return { title: '아티팩트', robots: { index: false, follow: false } };
    const d = doc.data() as { title?: string; summary?: string; description?: string; visibility?: string };
    if (d.visibility === 'private') {
      return { title: '아티팩트', robots: { index: false, follow: false } };
    }
    const title = d.title ? `${d.title} — 아티팩트` : '아티팩트';
    const summary = (d.summary || d.description || '').trim();
    return {
      title,
      description: summary || undefined,
      robots: { index: false, follow: false },
      openGraph: {
        title,
        description: summary || undefined,
        url: `${SITE_URL}/artifact/${slug}`,
        siteName: 'duckblog',
        type: 'website',
        images: [
          {
            url: `${SITE_URL}/og/artifact.png`,
            width: 1200,
            height: 630,
            alt: title,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description: summary || undefined,
        images: [`${SITE_URL}/og/artifact.png`],
      },
    };
  } catch {
    return { title: '아티팩트', robots: { index: false, follow: false } };
  }
}

export default async function ArtifactViewerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ArtifactViewerClient slug={slug} />;
}