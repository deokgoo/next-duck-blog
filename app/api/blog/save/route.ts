import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebaseAdmin';
import { requireAdmin } from '@/lib/auth/serverAuth';
import { revalidateOnPostCreate, revalidateOnPostUpdate } from '@/lib/revalidation';
import { submitUrlToIndexNow } from '@/lib/indexnow';
import siteMetadata from '@/data/siteMetadata';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const { content, metadata } = body;
    let { previousSlug } = body;

    // 슬러그 생성 및 정제 (Firestore Document ID 단계에서는 / 가 포함되면 안 됨)
    let slug =
      metadata.slug ||
      metadata.title
        .toLowerCase()
        .replace(/[^a-z0-9가-힣]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');

    // 슬러그 및 이전 슬러그 정제: /가 포함되어 있다면 마지막 부분만 사용 (Firestore doc ID 규칙 준수)
    if (slug.includes('/')) {
      slug = slug.split('/').pop() || slug;
    }

    if (previousSlug && previousSlug.includes('/')) {
      previousSlug = previousSlug.split('/').pop() || previousSlug;
    }

    // 집필 사이클 상태 보존: 에디터 저장(draft=true)이 ai-polishing/human-review/approved를
    // draft로 되돌리지 않도록 기존 상태를 유지한다. 명시적 게시(draft=false)는 허용.
    // pin도 같은 이유로 보존한다: 아래 set()이 merge 없는 전체 덮어쓰기라
    // postData에 pinned를 싣지 않으면 에디터 저장만으로 고정이 조용히 사라진다.
    // slug가 바뀌는 경우 원본은 previousSlug 문서이므로 그쪽에서 읽는다.
    const WRITING_CYCLE_STATUSES = ['ai-polishing', 'human-review', 'approved'];
    let postStatus: string = metadata.draft ? 'draft' : 'published';
    let preservedPinned = false;
    try {
      const sourceSlug = previousSlug && previousSlug !== slug ? previousSlug : slug;
      const existingDoc = await db.collection('posts').doc(sourceSlug).get();
      const existingData = existingDoc.exists ? existingDoc.data() : undefined;
      const existingStatus = existingData?.status;
      if (metadata.draft && existingStatus && WRITING_CYCLE_STATUSES.includes(existingStatus)) {
        postStatus = existingStatus;
      }
      preservedPinned = existingData?.pinned === true;
    } catch (statusCheckError) {
      console.error('기존 상태 확인 실패 (무시하고 진행):', statusCheckError);
    }

    // Firestore에 저장할 데이터 구성
    const category = metadata.category || 'dev';
    const postData: Record<string, any> = {
      slug,
      title: metadata.title,
      category,
      date: metadata.date,
      tags: metadata.tags || [],
      summary: metadata.summary || '',
      body: { code: '', raw: content },
      content: content,
      status: postStatus,
      // 전체 덮어쓰기이므로 기존 pin 값을 명시적으로 싣는다 (키 생략 = 소실)
      pinned: preservedPinned,
      layout: metadata.layout || 'PostLayout',
      images: metadata.images || [],
      lastmod: new Date().toISOString(),
    };

    // undefined 필드는 제외 (Firestore는 undefined 허용 안 함)
    if (metadata.createdAt !== undefined) {
      postData.createdAt = metadata.createdAt;
    }

    // i18n: translations 필드 저장 (없으면 null로 명시)
    postData.translations = metadata.translations || null;

    // Firestore에 문서 저장
    if (previousSlug && previousSlug !== slug) {
      // slug가 변경된 경우: 이전 문서 삭제 + 새 문서 생성을 원자적으로 수행
      await db.runTransaction(async (transaction: FirebaseFirestore.Transaction) => {
        transaction.delete(db.collection('posts').doc(previousSlug));
        transaction.set(db.collection('posts').doc(slug), postData);
      });
    } else {
      // 기존 동작: 덮어쓰기
      await db.collection('posts').doc(slug).set(postData);
    }

    // 캐시 무효화 — centralized revalidation handler
    if (previousSlug) {
      // previousSlug가 제공되면 update로 판단
      revalidateOnPostUpdate({
        slug,
        category,
        tags: metadata.tags || [],
        previousSlug,
        previousCategory: metadata.previousCategory || category,
        translations: postData.translations,
      });
    } else {
      // previousSlug가 없으면 새 포스트 create
      revalidateOnPostCreate({
        slug,
        category,
        tags: metadata.tags || [],
        translations: postData.translations,
      });
    }

    // IndexNow 알림: published 글만 fire-and-forget으로 전송
    try {
      if (postData.status === 'published') {
        const urls = [`${siteMetadata.siteUrl}/blog/${category}/${slug}`];
        if (previousSlug && previousSlug !== slug) {
          urls.push(`${siteMetadata.siteUrl}/blog/${category}/${previousSlug}`);
        }
        // locale URLs (IndexNow)
        if (postData.translations?.en) {
          urls.push(`${siteMetadata.siteUrl}/en/blog/${category}/${slug}`);
        }
        if (postData.translations?.jp) {
          urls.push(`${siteMetadata.siteUrl}/jp/blog/${category}/${slug}`);
        }
        submitUrlToIndexNow(urls).catch(() => {});
      }
    } catch (indexNowError) {
      console.error('IndexNow submission failed:', indexNowError);
    }

    return NextResponse.json({
      success: true,
      message: '블로그 포스트가 성공적으로 저장되었습니다!',
      slug,
    });
  } catch (error: any) {
    console.error('Firestore 저장 중 오류:', error);
    // 더 구체적인 오류 정보 출력 (디버깅용)
    return NextResponse.json(
      { 
        success: false, 
        message: '저장 중 오류가 발생했습니다.', 
        error: error?.message,
        pathError: error?.message?.includes('components') 
      },
      { status: 500 }
    );
  }
}
