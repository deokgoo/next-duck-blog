import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { ARTIFACTS_COLLECTION, Artifact, computeTtlUpdate, isExpired } from '@/lib/artifacts';
import { computeCacheUpdates } from '@/lib/artifactHash';

// 단일 아티팩트 조회: public은 누구나, private은 관리자만
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const doc = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();

    if (!doc.exists) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const artifact = { id: doc.id, ...doc.data() } as Artifact;

    if (artifact.visibility === 'private') {
      const admin = await requireAdmin(request);
      if (!admin.ok) return admin.response;
    }

    // lazy 만료: 조회 시점에 만료됐으면 삭제하고 404 (뷰어 페이지와 동일 규칙)
    if (isExpired(artifact)) {
      await doc.ref.delete();
      return NextResponse.json({ error: 'Expired' }, { status: 404 });
    }

    return NextResponse.json(artifact);
  } catch (error) {
    console.error('Error fetching artifact:', error);
    return NextResponse.json({ error: 'Failed to fetch artifact' }, { status: 500 });
  }
}

// 수정: 제목/설명/가시성/html/spec/summary (관리자만)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.ok) return admin.response;

    const { slug } = await params;
    const doc = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const body = await request.json();
    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    if (typeof body.title === 'string') updates.title = body.title;
    if (typeof body.description === 'string') updates.description = body.description;
    if (typeof body.summary === 'string') updates.summary = body.summary;
    if (body.visibility === 'public' || body.visibility === 'private') {
      updates.visibility = body.visibility;
    }
    if (typeof body.html === 'string') updates.html = body.html;
    if (body.kind === 'spec' || body.kind === 'html') updates.kind = body.kind;
    if (typeof body.favorite === 'boolean') updates.favorite = body.favorite;

    // TTL: ttlHours null = 무한 전환, 양의 수 = 지금부터 N시간 후 만료
    const ttl = computeTtlUpdate(body, updates.updatedAt as number);
    if ('error' in ttl) {
      return NextResponse.json({ error: ttl.error }, { status: 400 });
    }
    Object.assign(updates, ttl.updates);

    // spec/renderedHtml 원자 교체 + 캐시 무효화 규칙 (ADR 0008)
    const current = doc.data() as Artifact;
    const cache = computeCacheUpdates({
      currentSpec: typeof current.spec === 'string' ? current.spec : undefined,
      newSpec: typeof body.spec === 'string' ? body.spec : undefined,
      newRenderedHtml: typeof body.renderedHtml === 'string' ? body.renderedHtml : undefined,
      rendererVersion: typeof body.rendererVersion === 'string' ? body.rendererVersion : undefined,
      now: updates.updatedAt as number,
    });
    if (cache.error) {
      return NextResponse.json({ error: cache.error }, { status: 400 });
    }
    if (cache.updates) Object.assign(updates, cache.updates);

    await doc.ref.update(updates);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating artifact:', error);
    return NextResponse.json({ error: 'Failed to update artifact' }, { status: 500 });
  }
}

// 삭제 (관리자만)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.ok) return admin.response;

    const { slug } = await params;
    await db.collection(ARTIFACTS_COLLECTION).doc(slug).delete();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting artifact:', error);
    return NextResponse.json({ error: 'Failed to delete artifact' }, { status: 500 });
  }
}
