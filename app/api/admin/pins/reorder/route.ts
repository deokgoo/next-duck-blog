import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateHomeRoutes } from '@/lib/revalidation';
import { buildPinTimestamps } from '@/lib/pinOrder';

export const dynamic = 'force-dynamic';

const MAX_PINNED_POSTS = 3;
const MAX_SLUG_LENGTH = 512;

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

/**
 * pin 그룹 순서 재계산 (admin pin 관리 페이지 드래그 정렬 저장용).
 * body: { slugs: string[] } — 원하는 홈 표시 순서(0번이 가장 위).
 * 각 문서를 slug로 조회해 pinned=true 문서에만 pinnedAt을 다시 쓴다.
 * 위부터 1초 간격으로 타임스탬프가 감소해 pinnedAt 내림차순 = 표시 순서가 된다.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest('Invalid JSON body');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Body must be an object');
  }

  const { slugs } = body as Record<string, unknown>;
  if (
    !Array.isArray(slugs) ||
    slugs.length === 0 ||
    slugs.length > MAX_PINNED_POSTS ||
    slugs.some((s) => typeof s !== 'string' || !s || s.length > MAX_SLUG_LENGTH)
  ) {
    return badRequest(
      `Slugs must be an array of 1-${MAX_PINNED_POSTS} non-empty strings`
    );
  }

  try {
    const timestamps = buildPinTimestamps(slugs.length);
    const batch = db.batch();
    const updated: string[] = [];

    for (let i = 0; i < slugs.length; i++) {
      const slug = slugs[i] as string;
      const snapshot = await db.collection('posts').where('slug', '==', slug).limit(1).get();
      if (snapshot.empty) {
        return NextResponse.json({ error: `Post not found: ${slug}` }, { status: 404 });
      }
      const doc = snapshot.docs[0];
      const data = doc.data() || {};
      // pin 상태가 아닌 문서는 순서 대상이 아니다 (요청 위조/경합 방어).
      if (data.pinned !== true || data.status === 'deleted') {
        return badRequest(`Not a pinned post: ${slug}`);
      }
      batch.update(doc.ref, { pinnedAt: timestamps[i] });
      updated.push(slug);
    }

    await batch.commit();
    revalidateHomeRoutes();

    return NextResponse.json({ success: true, updated });
  } catch (error) {
    console.error('Error reordering pins:', error);
    return NextResponse.json({ error: 'Failed to reorder pins' }, { status: 500 });
  }
}