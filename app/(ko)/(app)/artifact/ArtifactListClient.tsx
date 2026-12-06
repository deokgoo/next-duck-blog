'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { ArtifactMeta } from '@/lib/artifacts';
import { Globe, Lock, Trash2, Copy, ExternalLink } from 'lucide-react';

function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ArtifactListClient() {
  const { user } = useAuth();
  const [artifacts, setArtifacts] = useState<ArtifactMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);

  const fetchArtifacts = async () => {
    if (!user) return;
    try {
      setIsLoading(true);
      const token = await user.getIdToken();
      const res = await fetch('/api/artifacts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('목록을 불러오지 못했습니다.');
      setArtifacts(await res.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchArtifacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const toggleVisibility = async (artifact: ArtifactMeta) => {
    if (!user) return;
    const next = artifact.visibility === 'public' ? 'private' : 'public';
    const token = await user.getIdToken();
    const res = await fetch(`/api/artifacts/${artifact.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: next }),
    });
    if (res.ok) fetchArtifacts();
  };

  const deleteArtifact = async (artifact: ArtifactMeta) => {
    if (!user) return;
    if (!confirm(`"${artifact.title}" 아티팩트를 삭제할까요?`)) return;
    setDeletingSlug(artifact.id);
    const token = await user.getIdToken();
    const res = await fetch(`/api/artifacts/${artifact.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setDeletingSlug(null);
    if (res.ok) fetchArtifacts();
  };

  const copyLink = async (artifact: ArtifactMeta) => {
    await navigator.clipboard.writeText(`${location.origin}/artifact/${artifact.id}`);
    setCopiedSlug(artifact.id);
    setTimeout(() => setCopiedSlug(null), 1500);
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900 dark:border-white" />
      </div>
    );
  }

  if (error) {
    return <p className="py-20 text-center text-sm text-red-500">{error}</p>;
  }

  if (artifacts.length === 0) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-gray-500 dark:text-gray-400">아티팩트가 없습니다.</p>
        <p className="mt-2 text-xs text-gray-400 dark:text-gray-500">
          에이전트에게 &quot;아티팩트 만들어줘&quot;라고 요청하면 여기에 표시됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {artifacts.map((artifact) => (
        <div
          key={artifact.id}
          className="flex flex-col rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
        >
          <div className="mb-2 flex items-start justify-between gap-2">
            <Link
              href={`/artifact/${artifact.id}`}
              className="text-base font-semibold text-gray-900 hover:text-primary-600 dark:text-white dark:hover:text-primary-400"
            >
              {artifact.title}
            </Link>
            <button
              onClick={() => toggleVisibility(artifact)}
              title={artifact.visibility === 'public' ? '클릭하면 비공개로 전환' : '클릭하면 공개로 전환'}
              className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                artifact.visibility === 'public'
                  ? 'bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-900/30 dark:text-green-400'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
              }`}
            >
              {artifact.visibility === 'public' ? (
                <>
                  <Globe className="h-3 w-3" /> 공개
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> 비공개
                </>
              )}
            </button>
          </div>

          {artifact.description && (
            <p className="mb-3 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">
              {artifact.description}
            </p>
          )}

          <p className="mb-4 text-xs text-gray-400 dark:text-gray-500">
            {formatDate(artifact.createdAt)} · {artifact.id}
          </p>

          <div className="mt-auto flex items-center gap-2">
            <Link
              href={`/artifact/${artifact.id}`}
              className="flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200"
            >
              <ExternalLink className="h-3.5 w-3.5" /> 열기
            </Link>
            <button
              onClick={() => copyLink(artifact)}
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedSlug === artifact.id ? '복사됨!' : '링크 복사'}
            </button>
            <button
              onClick={() => deleteArtifact(artifact)}
              disabled={deletingSlug === artifact.id}
              className="ml-auto rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 disabled:opacity-50 dark:hover:bg-red-900/20"
              title="삭제"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}