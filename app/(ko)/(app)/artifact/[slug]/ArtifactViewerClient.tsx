'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  canUseRenderedCache,
  resolveCacheVerdict,
  ttlStatus,
  ttlExpiresAt,
  artifactPutErrorMessage,
  TTL_PRESETS,
  type CacheCheck,
} from '@/lib/artifacts';
import { ArrowLeft, Loader2, Lock, Settings2, Copy, Check, Globe, Timer } from 'lucide-react';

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
  /** 만료 시각 (epoch ms). 미설정 = 무한 유지 */
  expiresAt?: number;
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

/**
 * 헤더 우측 아이콘 메뉴: 링크 복사(누구나) + 가시성·유지기간 편집(관리자만).
 * 편집은 PUT API(requireAdmin 게이트)에 위임하고, 실패하면 메뉴 안에 오류를 띄운다.
 */
function ArtifactShareMenu({
  slug,
  artifact,
  isAdmin,
  onToggleVisibility,
  onSetTtl,
}: {
  slug: string;
  artifact: ArtifactData;
  isAdmin: boolean;
  onToggleVisibility: () => Promise<string | null>;
  onSetTtl: (hours: number | null) => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  const isPublic = artifact.visibility === 'public';
  const status = ttlStatus(artifact);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/artifact/${slug}`);
      setError(null);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError('클립보드 복사에 실패했습니다.');
    }
  };

  const change = async (fn: () => Promise<string | null>) => {
    if (pending) return;
    setPending(true);
    try {
      setError(await fn());
    } finally {
      setPending(false);
    }
  };

  const visibilityBadge = (interactive: boolean) => (
    <button
      onClick={interactive ? () => change(onToggleVisibility) : undefined}
      disabled={!interactive || pending}
      title={interactive ? (isPublic ? '클릭하면 비공개로 전환' : '클릭하면 공개로 전환') : undefined}
      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
        isPublic
          ? 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400'
          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
      } ${interactive ? (isPublic ? 'hover:bg-green-100' : 'hover:bg-gray-200') : 'cursor-default'}`}
    >
      {isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
      {isPublic ? '공개' : '비공개'}
    </button>
  );

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="공유 및 설정"
        title="공유 및 설정"
        className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-800 dark:hover:text-gray-200"
      >
        <Settings2 className="h-4 w-4" />
      </button>
      {open && (
        <>
          {/* 바깥 클릭 시 닫기 */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1.5 w-64 rounded-xl border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-gray-900">
            <button
              onClick={copyLink}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? '링크 복사됨!' : '링크 복사'}
            </button>

            <div className="my-1.5 border-t border-gray-100 dark:border-gray-800" />

            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-xs text-gray-500 dark:text-gray-400">가시성</span>
              {visibilityBadge(isAdmin && !pending)}
            </div>

            <div className="px-2.5 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                  <Timer className="h-3 w-3" /> 유지기간
                </span>
                <span
                  className={`text-xs font-medium ${
                    status.tone === 'red'
                      ? 'text-red-500'
                      : status.tone === 'amber'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {status.text}
                </span>
              </div>
              {isAdmin && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {TTL_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      onClick={() => change(() => onSetTtl(p.hours))}
                      disabled={pending}
                      className="rounded-md border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!isAdmin && (
              <p className="px-2.5 pb-1 text-[11px] text-gray-400 dark:text-gray-500">
                가시성·유지기간은 관리자만 수정할 수 있습니다.
              </p>
            )}
            {error && <p className="px-2.5 pb-1 text-[11px] text-red-500">{error}</p>}
          </div>
        </>
      )}
    </div>
  );
}

export default function ArtifactViewerClient({ slug }: { slug: string }) {
  const { user, isAuthorized } = useAuth();
  const [artifact, setArtifact] = useState<ArtifactData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unauthorized' | 'notfound' | 'error'>('loading');
  // status/artifact가 어느 slug에 대한 판정인지 신원과 묶는다. 클라이언트
  // 내비게이션으로 slug가 교체되면 이전 아티팩트 상태(제목·가시성·TTL)로
  // 새 slug에 쓰기 가능한 메뉴가 뜨는 구간이 사라진다 (PR #107 review).
  const [settledSlug, setSettledSlug] = useState<string | null>(null);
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
          setSettledSlug(slug);
          return;
        }
        if (res.status === 404) {
          setStatus('notfound');
          setSettledSlug(slug);
          return;
        }
        if (!res.ok) {
          setStatus('error');
          setSettledSlug(slug);
          return;
        }
        setArtifact(await res.json());
        setStatus('ready');
        setSettledSlug(slug);
      } catch {
        if (!cancelled) {
          setStatus('error');
          setSettledSlug(slug);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, user]);

  /** 관리자 PUT 게이트를 통과한 수정만 낙관적으로 로컬 상태에 반영한다.
   *  대상 slug는 연산 시작 시점 값으로 고정한다 — 진행 중 slug가 교체돼도
   *  이전 상태로 계산한 값이 새 slug에 쓰이지 않는다 (PR #107 review). */
  const put = async (targetSlug: string, body: Record<string, unknown>): Promise<string | null> => {
    if (!user) return artifactPutErrorMessage(401);
    try {
      const res = await fetch(`/api/artifacts/${targetSlug}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${await user.getIdToken()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return res.ok ? null : artifactPutErrorMessage(res.status);
    } catch {
      return artifactPutErrorMessage(null);
    }
  };

  const toggleVisibility = async (): Promise<string | null> => {
    const target = artifact;
    if (!target || target.id !== slug) return artifactPutErrorMessage(null);
    const next = target.visibility === 'public' ? 'private' : 'public';
    const error = await put(target.id, { visibility: next });
    if (error) return error;
    // 완료 시점에 다른 아티팩트로 교체됐으면 그 상태를 오염시키지 않는다
    setArtifact((a) => (a && a.id === target.id ? { ...a, visibility: next } : a));
    return null;
  };

  const setTtl = async (hours: number | null): Promise<string | null> => {
    const target = artifact;
    if (!target || target.id !== slug) return artifactPutErrorMessage(null);
    const error = await put(target.id, { ttlHours: hours });
    if (error) return error;
    setArtifact((a) => (a && a.id === target.id ? { ...a, expiresAt: ttlExpiresAt(hours) } : a));
    return null;
  };

  if (status === 'loading' || settledSlug !== slug || (status === 'ready' && artifact?.id !== slug) || cacheVerdict === 'pending') {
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
        {user ? (
          <Link href="/artifact" className="text-sm text-primary-600 hover:underline dark:text-primary-400">
            목록으로 돌아가기
          </Link>
        ) : (
          // 비로그인 상태에서는 목록으로 돌아가는 버튼 비활성화 (숨기지 않음)
          <span aria-disabled="true" className="cursor-not-allowed select-none text-sm text-gray-400 opacity-50 dark:text-gray-500">
            목록으로 돌아가기
          </span>
        )}
      </div>
    );
  }

  const isSpec = artifact!.kind === 'spec';
  const spec = isSpec ? parseSpec(artifact!.spec) : null;

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-900">
      <div className="relative z-10 flex h-11 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4 dark:border-gray-800 dark:bg-gray-900">
        {user ? (
          <Link
            href="/artifact"
            className="flex items-center gap-1 text-xs font-medium text-gray-500 transition-colors hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 목록
          </Link>
        ) : (
          // 비로그인 상태에서는 목록 버튼 비활성화 (숨기지 않음, 내비게이션 없음)
          <span
            aria-disabled="true"
            title="로그인 후 목록으로 돌아갈 수 있습니다"
            className="flex cursor-not-allowed select-none items-center gap-1 text-xs font-medium text-gray-400 opacity-50 dark:text-gray-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 목록
          </span>
        )}
        <span className="truncate text-sm font-semibold text-gray-900 dark:text-white">
          {artifact!.title}
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span className="hidden text-xs text-gray-400 sm:block">{slug}</span>
          <ArtifactShareMenu
            key={slug}
            slug={slug}
            artifact={artifact!}
            isAdmin={isAuthorized}
            onToggleVisibility={toggleVisibility}
            onSetTtl={setTtl}
          />
        </div>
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