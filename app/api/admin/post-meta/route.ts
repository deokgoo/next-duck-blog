import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnPostUpdate } from '@/lib/revalidation';

export const dynamic = 'force-dynamic';

const VALID_LAYOUTS = ['PostSimple', 'PostLayout', 'PostBanner', 'PostModern'];
const VALID_STATUSES = [
  'published',
  'draft',
  'deleted',
  'ai-polishing',
  'human-review',
  'approved',
];

const MAX_SLUG_LENGTH = 512;
const MAX_CATEGORY_LENGTH = 64;
const MAX_TAGS = 50;
const MAX_TAG_LENGTH = 64;
const MAX_PINNED_POSTS = 3;

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

/**
 * 포스트 메타데이터 부분 업데이트 (admin overlay 인플레이스 편집용).
 * layout / status / category / tags / pinned 중 실제로 바뀐 필드만 merge 갱신한다.
 * 문서는 문서 ID가 아니라 slug 필드로 조회한다 (다중 세그먼트 slug 레거시 글 지원).
 */
export async function PATCH(request: NextRequest) {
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

  const { slug, layout, status, category, tags, pinned } = body as Record<string, unknown>;

  if (typeof slug !== 'string' || !slug || slug.length > MAX_SLUG_LENGTH) {
    return badRequest('Slug is required');
  }

  const requested: Record<string, unknown> = {};

  if (layout !== undefined) {
    if (typeof layout !== 'string' || !VALID_LAYOUTS.includes(layout)) {
      return badRequest(`Invalid layout. Allowed: ${VALID_LAYOUTS.join(', ')}`);
    }
    requested.layout = layout;
  }

  if (status !== undefined) {
    if (typeof status !== 'string' || !VALID_STATUSES.includes(status)) {
      return badRequest(`Invalid status. Allowed: ${VALID_STATUSES.join(', ')}`);
    }
    requested.status = status;
  }

  if (category !== undefined) {
    if (
      typeof category !== 'string' ||
      !category.trim() ||
      category.trim().length > MAX_CATEGORY_LENGTH ||
      /[\s/]/.test(category.trim())
    ) {
      return badRequest('Category must be a non-empty string without whitespace or "/"');
    }
    requested.category = category.trim();
  }

  if (tags !== undefined) {
    if (
      !Array.isArray(tags) ||
      tags.length > MAX_TAGS ||
      tags.some((t) => typeof t !== 'string' || t.trim().length > MAX_TAG_LENGTH)
    ) {
      return badRequest(
        `Tags must be an array of up to ${MAX_TAGS} strings (max ${MAX_TAG_LENGTH} chars each)`
      );
    }
    requested.tags = tags.map((t: string) => t.trim()).filter(Boolean);
  }

  if (pinned !== undefined) {
    if (typeof pinned !== 'boolean') {
      return badRequest('Pinned must be a boolean');
    }
    requested.pinned = pinned;
  }

  if (Object.keys(requested).length === 0) {
    return badRequest('No fields to update');
  }

  try {
    // slug 필드로 조회한 문서에만 쓴다. slug에 경로 조작 문자열이 와도
    // 컬렉션 밖 문서를 건드릴 수 없다.
    const snapshot = await db.collection('posts').where('slug', '==', slug).limit(1).get();
    if (snapshot.empty) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    const doc = snapshot.docs[0];
    const existing = doc.data() || {};

    // pin 개수 제한(최대 MAX_PINNED_POSTS)은 쓰기 전에 강제한다.
    // pinned=true로 바꾸려는 요청에서 자기 자신이 이미 pin이 아니면,
    // 현재 pin된 글 수를 컬렉션 쿼리로 세어(전체 글 로딩 금지) 상한 초과면 거부.
    if (requested.pinned === true && existing.pinned !== true) {
      const pinnedSnapshot = await db.collection('posts').where('pinned', '==', true).get();
      // 이중 방어: 삭제됐는데 pinned가 남아 있는 레거시 문서는 개수에서 제외한다.
      // (deleted 글은 admin 목록에 안 나와 UI로 pin을 풀 수 없으므로 슬롯을 점유하면 안 된다)
      const activePinnedCount = pinnedSnapshot.docs.filter(
        (pinnedDoc) => pinnedDoc.data()?.status !== 'deleted'
      ).length;
      if (activePinnedCount >= MAX_PINNED_POSTS) {
        return badRequest(
          `메인 고정은 최대 ${MAX_PINNED_POSTS}개까지 가능합니다. 기존 고정을 해제하고 다시 시도해 주세요.`
        );
      }
    }

    // 실제 변경분만 추린다 (lastmod는 변경이 있을 때만 갱신)
    const updates: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(requested)) {
      const current = existing[field];
      const unchanged = Array.isArray(value)
        ? Array.isArray(current) &&
          current.length === value.length &&
          current.every((item: unknown, i: number) => item === value[i])
        : current === value;
      if (!unchanged) updates[field] = value;
    }

    // pin/unpin이 실제로 변경될 때만 pinnedAt을 함께 관리한다.
    // pin: 등록 시각 저장(최근 pin이 위), unpin: 필드 제거.
    if (updates.pinned === true) {
      updates.pinnedAt = new Date().toISOString();
    } else if (updates.pinned === false) {
      updates.pinnedAt = FieldValue.delete();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ success: true, slug, updates: {}, unchanged: true });
    }

    updates.lastmod = new Date().toISOString();
    await doc.ref.set(updates, { merge: true });

    revalidateOnPostUpdate({
      slug,
      category: (updates.category as string) || existing.category || 'dev',
      tags: (updates.tags as string[]) || (Array.isArray(existing.tags) ? existing.tags : []),
      previousCategory: existing.category,
      previousTags: Array.isArray(existing.tags) ? existing.tags : [],
      translations: existing.translations ?? null,
    });

    return NextResponse.json({ success: true, slug, updates });
  } catch (error) {
    console.error('Error updating post meta:', error);
    return NextResponse.json({ error: 'Failed to update post meta' }, { status: 500 });
  }
}
