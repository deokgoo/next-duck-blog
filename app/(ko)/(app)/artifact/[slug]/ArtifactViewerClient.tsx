'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { canUseRenderedCache, resolveCacheVerdict, type CacheCheck } from '@/lib/artifacts';
import { ArrowLeft, Loader2, Lock } from 'lucide-react';

interface ArtifactData {
  id: string;
  title: string;
  /** kind 미지정 = html (레거시) */
  kind?: 'spec' | 'html';
  html?: string;
  spec?: string;
  /** 발행 시점 정적 HTML 캐시 (ADR 0008) */
  renderedHtml?: string;
  /** spec 문자열의 SHA-256 hex — 캐시 무효화 판정용 */
  specHash?: string;
  rendererVersion?: string;
  renderedAt?: number;
  summary?: string;
  visibility: 'public' | 'private';
}

// spec 아티팩트일 때만 로드되는 렌더러 (지연 로딩)
const ArtifactSpecRenderer = dynamic(
  () => import('artifact-renderer').then((m) => ({ default: m.ArtifactSpecRenderer })),
  {
  ssr: false,
  loading: () => (
    <div className="flex flex-1 items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
    </div>
  ),
});

function parseSpec(specStr?: string): Record<string, unknown> | null {
  if (!specStr) return null;
  try {
    const parsed = JSON.parse(specStr);
    return typeof parsed === 'object' && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * renderedHtml 캐시 해시 검증 (Web Crypto SHA-256).
 * 검증 실패는 화면 오류가 아니라 렌더러 폴백으로 이어진다 (ADR 0008).
 */
async function verifySpecHash(spec: string, expectedHash: string): Promise<boolean> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(spec));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    return hex === expectedHash;
  } catch {
    return false;
  }
}

export default function ArtifactViewerClient({ slug }: { slug: string }) {
  const { user } = useAuth();
  const [artifact, setArtifact] = useState<ArtifactData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unauthorized' | 'notfound' | 'error'>('loading');
  // 캐시 검증 결과를 판정 시점의 아티팩트 신원(id + specHash)과 묶어 보관한다.
  // 클라이언트 내비게이션으로 아티팩트가 교체되어도 이전 판정은 재사용되지 않는다 (PR #97 review).
  // 주의: artifact 설정 직후~이펙트 실행 사이의 렌더에서 렌더러 분기가 마운트되면
  // lazy import가 발동해 렌더러 청크가 로드된다 — 그래서 파생 판정값으로 동기 차단한다.
  const [cacheCheck, setCacheCheck] = useState<CacheCheck | null>(null);
  const cacheVerdict = resolveCacheVerdict(artifact, cacheCheck);

  useEffect(() => {
    if (!artifact || !canUseRenderedCache(artifact)) return;
    let cancelled = false;
    verifySpecHash(artifact.spec ?? '', artifact.specHash!).then((ok) => {
      if (!cancelled) setCacheCheck({ id: artifact.id, specHash: artifact.specHash!, ok });
    });
    return () => {
      cancelled = true;
    };
  }, [artifact]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers: Record<string, string> = {};
        if (user) {
          headers.Authorization = `Bearer ${await user.getIdToken()}`;
        }
        const res = await fetch(`/api/artifacts/${slug}`, { headers });
        if (cancelled) return;
        if (res.status === 401) {
          setStatus('unauthorized');
          return;
        }
        if (res.status === 404) {
          setStatus('notfound');
          return;
        }
        if (!res.ok) {
          setStatus('error');
          return;
        }
        setArtifact(await res.json());
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, user]);

  if (status === 'loading' || cacheVerdict === 'pending') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-gray-900">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (status === 'unauthorized') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 px-4 dark:bg-gray-900">
        <Lock className="h-10 w-10 text-gray-400" />
        <p className="text-sm text-gray-600 dark:text-gray-300">비공개 아티팩트입니다. 로그인이 필요합니다.</p>
        <Link
          href="/login"
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700 dark:bg-white dark:text-gray-900"
        >
          로그인하러 가기
        </Link>
      </div>
    );
  }

  if (status === 'notfound' || status === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 dark:bg-gray-900">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {status === 'notfound' ? '아티팩트를 찾을 수 없습니다.' : '아티팩트를 불러오지 못했습니다.'}
        </p>
        <Link href="/artifact" className="text-sm text-primary-600 hover:underline dark:text-primary-400">
          목록으로 돌아가기
        </Link>
      </div>
    );
  }

  const isSpec = artifact!.kind === 'spec';
  const spec = isSpec ? parseSpec(artifact!.spec) : null;

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-900">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        <Link
          href="/artifact"
          className="flex items-center gap-1 text-xs font-medium text-gray-500 transition-colors hover:text-gray-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> 목록
        </Link>
        <span className="truncate text-sm font-semibold text-gray-900 dark:text-white">
          {artifact!.title}
        </span>
        <span className="ml-auto shrink-0 text-xs text-gray-400">{slug}</span>
      </div>
      {cacheVerdict === 'valid' ? (
        // 정적 HTML 캐시 경로 (ADR 0008): 렌더러 번들을 로드하지 않는다.
        // sandbox는 html 경로와 동일하게 유지 (allow-same-origin 부여 금지).
        // 주석: 정적 HTML은 자체 스타일로 동작하므로 블로그 다크모드 토글과 동기화되지
        // 않는다 (postMessage 등 동기화는 이번 범위 밖).
        <iframe
          title={artifact!.title}
          srcDoc={artifact!.renderedHtml}
          sandbox="allow-scripts allow-modals allow-popups allow-forms allow-pointer-lock"
          className="min-w-0 flex-1 border-0 bg-white"
        />
      ) : isSpec && spec ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-white dark:bg-[#0d1017]">
          <ArtifactSpecRenderer spec={spec} />
        </div>
      ) : isSpec ? (
        <div className="flex flex-1 items-center justify-center">
          <p className="text-sm text-gray-500">스펙을 해석할 수 없습니다.</p>
        </div>
      ) : (
        <iframe
          title={artifact!.title}
          srcDoc={artifact!.html}
          sandbox="allow-scripts allow-modals allow-popups allow-forms allow-pointer-lock"
          className="min-w-0 flex-1 border-0 bg-white"
        />
      )}
    </div>
  );
}