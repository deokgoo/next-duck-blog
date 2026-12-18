import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { ARTIFACTS_COLLECTION, generateSlug, toMeta } from '@/lib/artifacts';
import { RENDERED_CACHE_MAX_BYTES, renderedCacheSizeOk, specHash } from '@/lib/artifactHash';

// 아티팩트 목록 (관리자만, html/spec 제외)
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin.ok) return admin.response;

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
    const admin = await requireAdmin(request);
    if (!admin.ok) return admin.response;

    const body = await request.json();
    const { title, html, spec, summary, description, visibility, renderedHtml, rendererVersion } = body;

    const kind = body.kind === 'spec' ? 'spec' : 'html';
    if (kind === 'spec' ? !spec : !html) {
      return NextResponse.json(
        { error: kind === 'spec' ? 'spec is required for kind=spec' : 'html is required' },
        { status: 400 }
      );
    }
    if (!title) {
      return NextResponse.json({ error: 'title is required' }, { status: 400 });
    }
    // 타입 검증 (PR #97 review): 잘못된 타입은 조용히 무시하지 않고 400으로 거부한다.
    // 비문자열 spec/renderedHtml이 Buffer.byteLength까지 도달하면 500이 된다.
    if (spec !== undefined && typeof spec !== 'string') {
      return NextResponse.json({ error: 'spec must be a string' }, { status: 400 });
    }
    if (renderedHtml !== undefined && (typeof renderedHtml !== 'string' || renderedHtml === '')) {
      return NextResponse.json({ error: 'renderedHtml must be a non-empty string' }, { status: 400 });
    }
    if (rendererVersion !== undefined && typeof rendererVersion !== 'string') {
      return NextResponse.json({ error: 'rendererVersion must be a string' }, { status: 400 });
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
    const data: Record<string, unknown> = {
      title,
      kind,
      summary: typeof summary === 'string' ? summary : null,
      description: description || null,
      visibility: visibility === 'public' ? 'public' : 'private',
      createdAt: now,
      updatedAt: now,
    };
    if (kind === 'spec') {
      data.spec = spec;
      // 발행 시점 정적 HTML 캐시 (ADR 0008) — 있으면 해시와 함께 저장
      if (typeof renderedHtml === 'string' && renderedHtml.length > 0) {
        if (!renderedCacheSizeOk(spec, renderedHtml)) {
          return NextResponse.json(
            { error: `spec + renderedHtml exceeds ${RENDERED_CACHE_MAX_BYTES} bytes — bundle-mode output?` },
            { status: 400 }
          );
        }
        data.renderedHtml = renderedHtml;
        data.specHash = specHash(spec);
        data.rendererVersion = typeof rendererVersion === 'string' ? rendererVersion : null;
        data.renderedAt = now;
      }
    } else {
      data.html = html;
    }
    await db.collection(ARTIFACTS_COLLECTION).doc(slug).set(data);

    return NextResponse.json({ id: slug });
  } catch (error) {
    console.error('Error creating artifact:', error);
    return NextResponse.json({ error: 'Failed to create artifact' }, { status: 500 });
  }
}
