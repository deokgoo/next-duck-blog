import type { Metadata } from 'next';
import { cache } from 'react';
import Link from 'next/link';
import { db } from '@/lib/firebaseAdmin';
import { ARTIFACTS_COLLECTION, isExpired } from '@/lib/artifacts';
import ArtifactViewerClient from './ArtifactViewerClient';

const SITE_URL = 'https://duckblog.dev';

interface ArtifactDoc {
  title?: string;
  summary?: string;
  description?: string;
  visibility?: string;
  kind?: string;
  spec?: string;
  specHash?: string;
  rendererVersion?: string;
  expiresAt?: number;
}

// generateMetadata와 본문이 동일 요청에서 같은 문서를 중복 조회하지 않도록 cache()로 묶는다.
const getArtifactDoc = cache(async (slug: string): Promise<ArtifactDoc | null> => {
  const doc = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();
  if (!doc.exists) return null;
  return doc.data() as ArtifactDoc;
});

// SSR 메타: title/summary → meta description + og 태그 (visibility 무관, AI 크롤러 가독성)
// robots 정책: public만 색인 허용, private은 noindex (프라이버시 게이트)
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const d = await getArtifactDoc(slug);
    if (!d) return { title: '아티팩트', robots: { index: false, follow: false } };
    // 만료 문서는 내용 노출 없이 noindex
    if (isExpired(d)) return { title: '만료된 아티팩트', robots: { index: false, follow: false } };
    const title = d.title ? `${d.title} — 아티팩트` : '아티팩트';
    const summary = (d.summary || d.description || '').trim();
    const metadata: Metadata = {
      title,
      description: summary || undefined,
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
    // public은 기본 색인 허용(robots 미설정), private만 noindex
    if (d.visibility !== 'public') {
      metadata.robots = { index: false, follow: false };
    }
    return metadata;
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
  let doc: ArtifactDoc | null = null;
  try {
    doc = await getArtifactDoc(slug);
  } catch {
    doc = null;
  }
  // lazy 만료: 조회 시점에 만료됐으면 삭제하고 안내만 렌더 (API GET과 동일 규칙).
  // 삭제 실패해도 만료 안내는 노출한다.
  if (doc && isExpired(doc)) {
    try {
      await db.collection(ARTIFACTS_COLLECTION).doc(slug).delete();
    } catch {
      // noop
    }
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 dark:bg-gray-900">
        <p className="text-sm text-gray-600 dark:text-gray-300">만료되어 삭제된 아티팩트입니다.</p>
        <Link href="/artifact" className="text-sm text-primary-600 hover:underline dark:text-primary-400">
          목록으로 돌아가기
        </Link>
      </div>
    );
  }
  // 프라이버시 게이트: public + spec 아티팩트만 spec을 SSR embed (private은 유출 금지).
  // 임베딩 형식은 artifact-renderer 빌드 산출물 관례와 동일 — data-sha256은 원본 spec 해시,
  // 본문 <는 \u003c로 이스케이프(파싱 시 원복). 봇은 JS 없이도 spec을 정적으로 읽을 수 있다.
  const embedSpec = doc && doc.visibility === 'public' && doc.spec ? doc.spec : null;
  return (
    <>
      {embedSpec ? (
        <script
          type="application/json"
          id="artifact-renderer-spec"
          data-version={doc!.rendererVersion ?? ''}
          data-sha256={doc!.specHash ?? ''}
          dangerouslySetInnerHTML={{ __html: embedSpec.replace(/</g, '\\u003c') }}
        />
      ) : null}
      <ArtifactViewerClient slug={slug} />
    </>
  );
}