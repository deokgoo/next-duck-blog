import { NextRequest, NextResponse } from 'next/server';
import type { DocumentReference } from 'firebase-admin/firestore';
import { db } from '@/lib/firebaseAdmin';
import { verifyAuth } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/versions?slug=<slug>&limit=<n>
 * 포스트의 집필 버전(post_versions 서브컬렉션) 목록을 최신순으로 반환한다.
 * diff는 길 수 있으므로 목록 조회에서는 제외하고, 단건 조회(?id=)에서만 포함한다.
 */
export async function GET(request: NextRequest) {
  try {
    if (!(await verifyAuth(request))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const slug = searchParams.get('slug');
    const versionId = searchParams.get('id');
    const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10) || 20, 100);

    if (!slug) {
      return NextResponse.json({ error: 'Slug is required' }, { status: 400 });
    }

    // slug → 문서 참조 해석: 문서 ID와 slug 필드가 다를 수 있으므로
    // (예: 문서 ID "web--oauth2", slug 필드 "web/oauth2")
    // 문서 ID 직접 조회 후 slug 필드 쿼리로 폴백한다.
    let postRef: DocumentReference | null = null;
    if (!slug.includes('/')) {
      const ref = db.collection('posts').doc(slug);
      if ((await ref.get()).exists) postRef = ref;
    }
    if (!postRef) {
      const snap = await db.collection('posts').where('slug', '==', slug).limit(1).get();
      if (!snap.empty) postRef = snap.docs[0].ref;
    }
    if (!postRef) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    const postDoc = await postRef.get();
    if (!postDoc.exists) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    // 단건 조회: diff 포함
    if (versionId) {
      const versionDoc = await postRef.collection('versions').doc(versionId).get();
      if (!versionDoc.exists) {
        return NextResponse.json({ error: 'Version not found' }, { status: 404 });
      }
      const data = versionDoc.data() || {};
      return NextResponse.json({
        version: {
          id: versionDoc.id,
          instruction: data.instruction || '',
          summary: data.summary || '',
          diff: data.diff || '',
          agent: data.agent || 'opencode',
          createdAt: data.createdAt || null,
        },
      });
    }

    // 목록 조회: diff 제외. 소규모 컬렉션이므로 메모리 정렬
    // (신규 컬렉션의 자동 인덱스 생성 지연 회피)
    const snap = await postRef.collection('versions').get();

    const versions = snap.docs
      .map((doc) => {
        const data = doc.data() || {};
        return {
          id: doc.id,
          instruction: data.instruction || '',
          summary: data.summary || '',
          agent: data.agent || 'opencode',
          createdAt: data.createdAt || null,
        };
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, limit);

    return NextResponse.json({ slug, count: versions.length, versions });
  } catch (error) {
    console.error('Error fetching post versions:', error);
    return NextResponse.json({ error: 'Failed to fetch post versions' }, { status: 500 });
  }
}