'use client';

import { useState, useEffect, useCallback } from 'react';
import { X, History, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { Post } from '@/lib/types';

type PostStatus = NonNullable<Post['status']>;

const STATUS_OPTIONS: { value: PostStatus; label: string; color: string }[] = [
  { value: 'draft', label: '초안', color: 'bg-gray-400' },
  { value: 'ai-polishing', label: 'AI 작업 중', color: 'bg-blue-500' },
  { value: 'human-review', label: '검토 대기', color: 'bg-amber-500' },
  { value: 'approved', label: '승인됨', color: 'bg-purple-500' },
  { value: 'published', label: '전시 중', color: 'bg-green-500' },
];

type VersionSummary = {
  id: string;
  instruction: string;
  summary: string;
  agent: string;
  createdAt: string | null;
};

type VersionDetail = VersionSummary & { diff: string };

interface StudioPanelProps {
  slug: string | null;
  status: PostStatus | undefined;
  onStatusChange: (status: PostStatus) => void;
  onClose: () => void;
}

export default function StudioPanel({ slug, status, onStatusChange, onClose }: StudioPanelProps) {
  const { user } = useAuth();
  const [currentStatus, setCurrentStatus] = useState<PostStatus>(status || 'draft');
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [isLoadingVersions, setIsLoadingVersions] = useState(false);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [diffCache, setDiffCache] = useState<Record<string, VersionDetail>>({});
  const [loadingDiffId, setLoadingDiffId] = useState<string | null>(null);

  useEffect(() => {
    setCurrentStatus(status || 'draft');
  }, [status]);

  const fetchVersions = useCallback(async () => {
    if (!slug || !user) return;
    setIsLoadingVersions(true);
    setVersionsError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/admin/versions?slug=${encodeURIComponent(slug)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('버전 목록을 불러오지 못했습니다.');
      const data = await res.json();
      setVersions(data.versions || []);
    } catch (err) {
      setVersionsError(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setIsLoadingVersions(false);
    }
  }, [slug, user]);

  useEffect(() => {
    fetchVersions();
  }, [fetchVersions]);

  const handleStatusChange = async (next: PostStatus) => {
    if (!slug || !user || next === currentStatus) return;
    setIsChangingStatus(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/blog/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ slug, status: next }),
      });
      if (!res.ok) throw new Error('상태 변경에 실패했습니다.');
      setCurrentStatus(next);
      onStatusChange(next);
    } catch (err) {
      alert(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setIsChangingStatus(false);
    }
  };

  const toggleDiff = async (version: VersionSummary) => {
    if (expandedId === version.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(version.id);
    if (diffCache[version.id] || !slug || !user) return;

    setLoadingDiffId(version.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch(
        `/api/admin/versions?slug=${encodeURIComponent(slug)}&id=${encodeURIComponent(version.id)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error('diff를 불러오지 못했습니다.');
      const data = await res.json();
      setDiffCache((prev) => ({ ...prev, [version.id]: data.version }));
    } catch (err) {
      console.error('Error fetching version diff:', err);
    } finally {
      setLoadingDiffId(null);
    }
  };

  const currentLabel = STATUS_OPTIONS.find((o) => o.value === currentStatus);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* 배경 오버레이 */}
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden="true" />

      {/* 패널 */}
      <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex items-center space-x-2">
            <History className="h-4 w-4 text-slate-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">집필 이력</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!slug ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              저장 후 집필 이력을 확인할 수 있습니다.
            </p>
          ) : (
            <>
              {/* 상태 선택 */}
              <div className="mb-6">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  집필 상태
                </label>
                <div className="flex items-center space-x-2">
                  <span className={`h-2 w-2 rounded-full ${currentLabel?.color || 'bg-gray-400'}`} />
                  <select
                    value={currentStatus}
                    onChange={(e) => handleStatusChange(e.target.value as PostStatus)}
                    disabled={isChangingStatus}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {isChangingStatus && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                </div>
                <p className="mt-1.5 text-xs text-slate-400">
                  터미널 OpenCode 세션에서 버전을 기록하면 아래 타임라인에 표시됩니다.
                </p>
              </div>

              {/* 버전 타임라인 */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    대화 버전 ({versions.length})
                  </label>
                  <button
                    onClick={fetchVersions}
                    className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                  >
                    새로고침
                  </button>
                </div>

                {isLoadingVersions ? (
                  <div className="flex items-center space-x-2 py-4 text-sm text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>불러오는 중...</span>
                  </div>
                ) : versionsError ? (
                  <p className="py-4 text-sm text-red-500">{versionsError}</p>
                ) : versions.length === 0 ? (
                  <p className="py-4 text-sm text-slate-400">
                    기록된 대화가 없습니다. 터미널에서{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 text-xs dark:bg-slate-800">
                      node scripts/studio.mjs add-version
                    </code>
                    으로 기록할 수 있습니다.
                  </p>
                ) : (
                  <ol className="relative space-y-3 border-l border-slate-200 pl-4 dark:border-slate-700">
                    {versions.map((version) => {
                      const isExpanded = expandedId === version.id;
                      const detail = diffCache[version.id];
                      return (
                        <li key={version.id} className="relative">
                          <span className="absolute -left-[21.5px] top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-slate-300 dark:border-slate-900 dark:bg-slate-600" />
                          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                            <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                              <span>
                                {version.createdAt
                                  ? new Date(version.createdAt).toLocaleString('ko-KR')
                                  : '시각 미상'}
                                {' · '}
                                {version.agent}
                              </span>
                              <button
                                onClick={() => toggleDiff(version)}
                                className="flex items-center space-x-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                                <span>변경 내용</span>
                              </button>
                            </div>
                            <div className="mb-1 rounded bg-blue-50 px-2 py-1.5 text-xs text-blue-900 dark:bg-blue-900/20 dark:text-blue-200">
                              <span className="font-semibold">지시: </span>
                              {version.instruction}
                            </div>
                            <p className="text-sm text-slate-700 dark:text-slate-300">
                              {version.summary}
                            </p>
                            {isExpanded && (
                              <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                                {loadingDiffId === version.id ? (
                                  <div className="flex items-center space-x-2 text-xs text-slate-400">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    <span>불러오는 중...</span>
                                  </div>
                                ) : detail?.diff ? (
                                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                    {detail.diff}
                                  </pre>
                                ) : (
                                  <p className="text-xs text-slate-400">기록된 변경 내용이 없습니다.</p>
                                )}
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}