import { NextRequest, NextResponse } from 'next/server';
import { updateAuthor } from '@/lib/firestore';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnAuthorUpdate } from '@/lib/revalidation';

// authors 문서에서 편집을 허용하는 필드 화이트리스트 (lib/types Authors 기준)
const STRING_FIELDS: Record<string, number> = {
  name: 200,
  avatar: 2048,
  occupation: 200,
  company: 200,
  email: 320,
  twitter: 2048,
  linkedin: 2048,
  github: 2048,
  facebook: 2048,
  youtube: 2048,
  mastodon: 2048,
  threads: 2048,
  instagram: 2048,
  layout: 100,
  blogTitle: 200,
  blogDescription: 1000,
  siteLogo: 2048,
  favicon: 2048,
  socialBanner: 2048,
};
const STRING_ARRAY_FIELDS = ['visibleSocials', 'featuredTags'] as const;
// URL로 렌더링되는 필드는 스킴을 제한한다 (OG metadata 파손/javascript: 방지)
const URL_FIELDS = new Set(['avatar', 'siteLogo', 'favicon', 'socialBanner']);

function isValidUrl(value: string): boolean {
  if (value === '') return true;
  if (/[\s\\]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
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

  const { slug, data } = body as Record<string, unknown>;

  if (typeof slug !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(slug)) {
    return NextResponse.json({ error: 'Invalid slug' }, { status: 400 });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return NextResponse.json({ error: 'Missing data' }, { status: 400 });
  }

  const record = data as Record<string, unknown>;
  const updates: Record<string, unknown> = { slug };

  for (const [field, maxLength] of Object.entries(STRING_FIELDS)) {
    if (record[field] === undefined) continue;
    const value = record[field];
    if (typeof value !== 'string' || value.length > maxLength) {
      return NextResponse.json(
        { error: `${field} must be a string of at most ${maxLength} characters` },
        { status: 400 }
      );
    }
    if (URL_FIELDS.has(field) && !isValidUrl(value)) {
      return NextResponse.json(
        { error: `${field} must be an http(s) URL or a root-relative path` },
        { status: 400 }
      );
    }
    updates[field] = value;
  }

  for (const field of STRING_ARRAY_FIELDS) {
    if (record[field] === undefined) continue;
    const value = record[field];
    if (
      !Array.isArray(value) ||
      value.length > 50 ||
      value.some((item) => typeof item !== 'string' || item.length > 64)
    ) {
      return NextResponse.json(
        { error: `${field} must be an array of up to 50 strings (max 64 chars each)` },
        { status: 400 }
      );
    }
    updates[field] = value;
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  }

  try {
    await updateAuthor(slug, updates);

    revalidateOnAuthorUpdate(slug);

    return NextResponse.json({ success: true, slug });
  } catch (error) {
    console.error('Error updating author:', error);
    return NextResponse.json({ error: 'Failed to update author' }, { status: 500 });
  }
}
