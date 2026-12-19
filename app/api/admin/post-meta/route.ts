import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnPostUpdate } from '@/lib/revalidation';

export const dynamic = 'force-dynamic';

const VALID_LAYOUTS = ['PostSimple', 'PostLayout', 'PostBanner', 'PostModern'];
const VALID_STATUSES = ['published', 'draft', 'deleted', 'ai-polishing', 'human-review', 'approved'];

/**
 * 포스트 메타데이터 부분 업데이트 (admin overlay 인플레이스 편집용).
 * layout / status / category / tags 만 merge 갱신한다.
 */
export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const { slug, layout, status, category, tags } = body;

    if (!slug || typeof slug !== 'string') {
      return NextResponse.json({ error: 'Slug is required' }, { status: 400 });
    }

    const updates: Record<string, unknown> = { lastmod: new Date().toISOString() };

    if (layout !== undefined) {
      if (!VALID_LAYOUTS.includes(layout)) {
        return NextResponse.json({ error: `Invalid layout. Allowed: ${VALID_LAYOUTS.join(', ')}` }, { status: 400 });
      }
      updates.layout = layout;
    }

    if (status !== undefined) {
      if (!VALID_STATUSES.includes(status)) {
        return NextResponse.json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` }, { status: 400 });
      }
      updates.status = status;
    }

    if (category !== undefined) {
      if (typeof category !== 'string' || !category.trim()) {
        return NextResponse.json({ error: 'Category must be a non-empty string' }, { status: 400 });
      }
      updates.category = category.trim();
    }

    if (tags !== undefined) {
      if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) {
        return NextResponse.json({ error: 'Tags must be an array of strings' }, { status: 400 });
      }
      updates.tags = tags.map((t: string) => t.trim()).filter(Boolean);
    }

    if (Object.keys(updates).length === 1) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    const docRef = db.collection('posts').doc(slug);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    const existing = snap.data() || {};
    await docRef.set(updates, { merge: true });

    revalidateOnPostUpdate({
      slug,
      category: (updates.category as string) || existing.category || 'dev',
      tags: (updates.tags as string[]) || existing.tags || [],
      previousCategory: existing.category,
      translations: existing.translations ?? null,
    });

    return NextResponse.json({ success: true, slug, updates });
  } catch (error) {
    console.error('Error updating post meta:', error);
    return NextResponse.json({ error: 'Failed to update post meta' }, { status: 500 });
  }
}