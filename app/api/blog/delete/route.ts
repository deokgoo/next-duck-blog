import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnPostDelete } from '@/lib/revalidation';

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    let { slug } = await request.json();
 
    if (!slug) {
      return NextResponse.json({ error: 'Slug is required' }, { status: 400 });
    }

    // 슬러그 정제: /가 포함되어 있다면 마지막 부분만 사용 (Firestore doc ID 규칙 준수)
    if (slug.includes('/')) {
      slug = slug.split('/').pop() || slug;
    }

    const docRef = db.collection('posts').doc(slug);
    const doc = await docRef.get();

    if (!doc.exists) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    // Extract category and tags from the post document before deletion
    const postData = doc.data();
    const category = postData?.category || '';
    const tags: string[] = postData?.tags || [];

    // 논리 삭제 (status를 'deleted'로 변경).
    // pinned도 함께 내린다: 남겨두면 pin 개수 제한(최대 3개)에 계속 잡히는데
    // deleted 글은 admin 목록에 나오지 않아 UI로 풀 경로가 없다.
    await docRef.update({ status: 'deleted', pinned: false });

    // 캐시 즉시 무효화 (centralized revalidation handler)
    revalidateOnPostDelete({ slug, category, tags });

    return NextResponse.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Error deleting post:', error);
    return NextResponse.json({ error: 'Failed to delete post' }, { status: 500 });
  }
}
