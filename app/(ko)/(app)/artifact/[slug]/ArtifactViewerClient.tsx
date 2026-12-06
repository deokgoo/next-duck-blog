'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { ArrowLeft, Loader2, Lock } from 'lucide-react';

interface ArtifactData {
  id: string;
  title: string;
  html: string;
  visibility: 'public' | 'private';
}

export default function ArtifactViewerClient({ slug }: { slug: string }) {
  const { user } = useAuth();
  const [artifact, setArtifact] = useState<ArtifactData | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unauthorized' | 'notfound' | 'error'>('loading');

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

  if (status === 'loading') {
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
      <iframe
        title={artifact!.title}
        srcDoc={artifact!.html}
        sandbox="allow-scripts allow-modals allow-popups allow-forms allow-pointer-lock"
        className="min-w-0 flex-1 border-0 bg-white"
      />
    </div>
  );
}