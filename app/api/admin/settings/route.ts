import { NextRequest, NextResponse } from 'next/server';
import { getAuthorBySlug, updateAuthor } from '@/lib/firestore';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnAuthorUpdate } from '@/lib/revalidation';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

// 사이트 전역 설정으로 노출할 authors/default 문서 필드 (화이트리스트)
const SETTINGS_FIELDS = [
  'blogTitle',
  'blogDescription',
  'siteLogo',
  'favicon',
  'socialBanner',
] as const;

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const author = await getAuthorBySlug('default');
    const settings = Object.fromEntries(
      SETTINGS_FIELDS.map((field) => [field, author?.[field] ?? ''])
    );
    return NextResponse.json({ settings });
  } catch (error) {
    console.error('Error fetching site settings:', error);
    return NextResponse.json({ error: 'Failed to fetch site settings' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const updates: Record<string, string> = {};

    for (const field of SETTINGS_FIELDS) {
      if (body[field] !== undefined) {
        if (typeof body[field] !== 'string') {
          return NextResponse.json({ error: `${field} must be a string` }, { status: 400 });
        }
        updates[field] = body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
    }

    await updateAuthor('default', updates);

    // root 레이아웃 metadata가 author 문서를 읽으므로 라우트 캐시 전체 무효화
    revalidateOnAuthorUpdate('default');
    revalidatePath('/', 'layout');

    return NextResponse.json({ success: true, updates });
  } catch (error) {
    console.error('Error updating site settings:', error);
    return NextResponse.json({ error: 'Failed to update site settings' }, { status: 500 });
  }
}