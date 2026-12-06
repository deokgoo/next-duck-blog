import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { verifyAuth } from '@/lib/auth/serverAuth';
import { ARTIFACTS_COLLECTION, Artifact } from '@/lib/artifacts';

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
      if (!(await verifyAuth(request))) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    return NextResponse.json(artifact);
  } catch (error) {
    console.error('Error fetching artifact:', error);
    return NextResponse.json({ error: 'Failed to fetch artifact' }, { status: 500 });
  }
}

// 수정: 제목/설명/가시성/html (관리자만)
export async function PUT(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    if (!(await verifyAuth(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { slug } = await params;
    const doc = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const body = await request.json();
    const updates: Record<string, unknown> = { updatedAt: Date.now() };
    if (typeof body.title === 'string') updates.title = body.title;
    if (typeof body.description === 'string') updates.description = body.description;
    if (body.visibility === 'public' || body.visibility === 'private') {
      updates.visibility = body.visibility;
    }
    if (typeof body.html === 'string') updates.html = body.html;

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
    if (!(await verifyAuth(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { slug } = await params;
    await db.collection(ARTIFACTS_COLLECTION).doc(slug).delete();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting artifact:', error);
    return NextResponse.json({ error: 'Failed to delete artifact' }, { status: 500 });
  }
}