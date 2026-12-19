import { NextRequest, NextResponse } from 'next/server';
import { getAuthorBySlug, updateAuthor } from '@/lib/firestore';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnAuthorUpdate } from '@/lib/revalidation';
import { revalidatePath } from 'next/cache';
import { SETTINGS_FIELDS, validateSettingsValue } from '@/lib/adminOverlay';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const author = await getAuthorBySlug('default');
    const settings = Object.fromEntries(
      SETTINGS_FIELDS.map((field) => {
        const value = author?.[field];
        return [field, typeof value === 'string' ? value : ''];
      })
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Body must be an object' }, { status: 400 });
  }

  try {
    const record = body as Record<string, unknown>;
    const updates: Record<string, string> = {};

    for (const field of SETTINGS_FIELDS) {
      if (record[field] !== undefined) {
        const error = validateSettingsValue(field, record[field]);
        if (error) {
          return NextResponse.json({ error }, { status: 400 });
        }
        updates[field] = record[field] as string;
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
