import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { verifyAuth } from '@/lib/auth/serverAuth';
import { ARTIFACTS_COLLECTION, generateSlug, toMeta } from '@/lib/artifacts';

// 아티팩트 목록 (관리자만, html 제외)
export async function GET(request: NextRequest) {
  try {
    if (!(await verifyAuth(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const snapshot = await db.collection(ARTIFACTS_COLLECTION).orderBy('createdAt', 'desc').get();
    const artifacts = snapshot.docs.map((doc) =>
      toMeta({ id: doc.id, ...doc.data() })
    );

    return NextResponse.json(artifacts);
  } catch (error) {
    console.error('Error fetching artifacts:', error);
    return NextResponse.json({ error: 'Failed to fetch artifacts' }, { status: 500 });
  }
}

// 아티팩트 생성 (관리자만)
export async function POST(request: NextRequest) {
  try {
    if (!(await verifyAuth(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { title, html, description, visibility } = body;

    if (!title || !html) {
      return NextResponse.json({ error: 'title and html are required' }, { status: 400 });
    }

    // slug: 지정 있으면 사용(충돌 시 409), 없으면 유일할 때까지 생성
    let slug = body.slug || '';
    if (slug) {
      const existing = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();
      if (existing.exists) {
        return NextResponse.json({ error: 'slug already exists' }, { status: 409 });
      }
    } else {
      for (;;) {
        slug = generateSlug();
        const existing = await db.collection(ARTIFACTS_COLLECTION).doc(slug).get();
        if (!existing.exists) break;
      }
    }

    const now = Date.now();
    await db.collection(ARTIFACTS_COLLECTION).doc(slug).set({
      title,
      html,
      description: description || null,
      visibility: visibility === 'public' ? 'public' : 'private',
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({ id: slug });
  } catch (error) {
    console.error('Error creating artifact:', error);
    return NextResponse.json({ error: 'Failed to create artifact' }, { status: 500 });
  }
}