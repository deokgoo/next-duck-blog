'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { ArtifactMeta, isExpired, TTL_PRESETS } from '@/lib/artifacts';
import {
  Globe,
  Lock,
  Trash2,
  Copy,
  ExternalLink,
  LayoutGrid,
  List as ListIcon,
  CheckSquare,
  Square,
  Star,
  Timer,
} from 'lucide-react';

type SortMode = 'newest' | 'oldest' | 'title';
type ViewMode = 'card' | 'list';

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: 'newest', label: '최신순' },
  { value: 'oldest', label: '오래된순' },
  { value: 'title', label: '제목 가나다순' },
];

function formatDateTime(ts: number) {
  return new Date(ts).toLocaleString('ko-KR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dayLabel(ts: number) {
  return new Date(ts).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
}

function VisibilityBadge({ artifact, onToggle }: { artifact: ArtifactMeta; onToggle: () => void }) {
  const isPublic = artifact.visibility === 'public';
  return (
    <button
      onClick={onToggle}
      title={isPublic ? '클릭하면 비공개로 전환' : '클릭하면 공개로 전환'}
      className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
        isPublic
          ? 'bg-green-50 text-green-700 hover:bg-green-100 dark:bg-green-900/30 dark:text-green-400'
          : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
      }`}
    >
      {isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
      {isPublic ? '공개' : '비공개'}
    </button>
  );
}

/** TTL 현재 상태: 무한 / 남은 시간 / 만료 */
function ttlStatus(a: ArtifactMeta): { text: string; tone: 'gray' | 'amber' | 'red' } {
  if (typeof a.expiresAt !== 'number') return { text: '무한', tone: 'gray' };
  const ms = a.expiresAt - Date.now();
  if (ms <= 0) return { text: '만료', tone: 'red' };
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 24) return { text: `${Math.floor(hours / 24)}일 남음`, tone: 'amber' };
  if (hours >= 1) return { text: `${hours}시간 남음`, tone: 'amber' };
  return { text: `${Math.max(1, Math.floor(ms / 60_000))}분 남음`, tone: 'amber' };
}

function FavoriteStar({ artifact, onToggle }: { artifact: ArtifactMeta; onToggle: () => void }) {
  const fav = artifact.favorite === true;
  return (
    <button
      onClick={onToggle}
      title={fav ? '즐겨찾기 해제' : '즐겨찾기 추가'}
      aria-label={fav ? '즐겨찾기 해제' : '즐겨찾기 추가'}
      className={`shrink-0 transition-colors ${
        fav ? 'text-amber-400 hover:text-amber-500' : 'text-gray-300 hover:text-amber-400 dark:text-gray-600 dark:hover:text-amber-400'
      }`}
    >
      <Star className="h-4 w-4" fill={fav ? 'currentColor' : 'none'} />
    </button>
  );
}

/** 유지기간(TTL) 프리셋 메뉴 — 클릭하면 만료 시각을 지금 기준으로 재설정 */
function TtlMenu({ artifact, onSet }: { artifact: ArtifactMeta; onSet: (hours: number | null) => void }) {
  const [open, setOpen] = useState(false);
  const status = ttlStatus(artifact);
  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        title="유지기간 설정"
        className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
          status.tone === 'red'
            ? 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-400'
            : status.tone === 'amber'
              ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-400'
              : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
        }`}
      >
        <Timer className="h-3 w-3" />
        {status.text}
      </button>
      {open && (
        <>
          {/* 바깥 클릭 시 닫기 */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-28 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-900">
            {TTL_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => {
                  setOpen(false);
                  onSet(p.hours);
                }}
                className="block w-full px-3 py-1.5 text-left text-xs text-gray-700 transition-colors hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                {p.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function SelectCheckbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`shrink-0 rounded transition-colors ${
        checked ? 'text-primary-600 dark:text-primary-400' : 'text-gray-300 hover:text-gray-400 dark:text-gray-600'
      }`}
    >
      {checked ? <CheckSquare className="h-4.5 w-4.5" /> : <Square className="h-4.5 w-4.5" />}
    </button>
  );
}

export default function ArtifactListClient() {
  const { user } = useAuth();
  const [artifacts, setArtifacts] = useState<ArtifactMeta[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [expiredOnly, setExpiredOnly] = useState(false);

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

  // 필터: 즐겨찾기만 / 만료만. 필터 결과도 전체 선택·그룹화·일괄 삭제의 대상이 된다
  const filtered = useMemo(
    () =>
      artifacts.filter((a) => {
        if (favOnly && a.favorite !== true) return false;
        if (expiredOnly && !isExpired(a)) return false;
        return true;
      }),
    [artifacts, favOnly, expiredOnly]
  );

  const sorted = useMemo(() => {
    const arr = [...filtered];
    if (sortMode === 'title') arr.sort((a, b) => a.title.localeCompare(b.title, 'ko'));
    else if (sortMode === 'oldest') arr.sort((a, b) => a.createdAt - b.createdAt);
    else arr.sort((a, b) => b.createdAt - a.createdAt);
    return arr;
  }, [filtered, sortMode]);

  // 날짜 정렬 시 날짜별 그룹화, 제목 정렬 시 플랫 리스트
  const groups = useMemo(() => {
    if (sortMode === 'title') return [{ key: 'all', label: null as string | null, items: sorted }];
    const map = new Map<string, { key: string; label: string; items: ArtifactMeta[] }>();
    for (const a of sorted) {
      const k = dayKey(a.createdAt);
      if (!map.has(k)) map.set(k, { key: k, label: dayLabel(a.createdAt), items: [] });
      map.get(k)!.items.push(a);
    }
    return [...map.values()];
  }, [sorted, sortMode]);

  const allSelected = sorted.length > 0 && sorted.every((a) => selected.has(a.id));

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelected(allSelected ? new Set() : new Set(sorted.map((a) => a.id)));
  };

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

  const toggleFavorite = async (artifact: ArtifactMeta) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/artifacts/${artifact.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ favorite: artifact.favorite !== true }),
    });
    if (res.ok) fetchArtifacts();
  };

  /** TTL 프리셋 선택: hours null = 무한, 양의 수 = 지금부터 N시간 후 만료 */
  const setTtl = async (artifact: ArtifactMeta, hours: number | null) => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch(`/api/artifacts/${artifact.id}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttlHours: hours }),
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
    if (res.ok) {
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(artifact.id);
        return next;
      });
      fetchArtifacts();
    }
  };

  const bulkDelete = async () => {
    if (!user || selected.size === 0) return;
    const count = selected.size;
    if (!confirm(`선택한 ${count}개의 아티팩트를 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setIsBulkDeleting(true);
    const token = await user.getIdToken();
    const results = await Promise.allSettled(
      [...selected].map((id) =>
        fetch(`/api/artifacts/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
      )
    );
    setIsBulkDeleting(false);
    const failed = results.filter((r) => r.status !== 'fulfilled' || !r.value.ok).length;
    setSelected(new Set());
    if (failed > 0) alert(`${failed}개 삭제에 실패했습니다.`);
    fetchArtifacts();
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

  const renderActions = (artifact: ArtifactMeta) => (
    <div className="flex items-center gap-1.5">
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
        className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 disabled:opacity-50 dark:hover:bg-red-900/20"
        title="삭제"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );

  const renderCard = (artifact: ArtifactMeta) => (
    <div
      key={artifact.id}
      className={`flex flex-col rounded-xl border bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:bg-gray-900 ${
        selected.has(artifact.id)
          ? 'border-primary-400 ring-1 ring-primary-400 dark:border-primary-500'
          : 'border-gray-200 dark:border-gray-800'
      }`}
    >
      <div className="mb-2 flex items-start gap-2">
        <SelectCheckbox
          checked={selected.has(artifact.id)}
          onToggle={() => toggleSelect(artifact.id)}
          label={`${artifact.title} 선택`}
        />
        <Link
          href={`/artifact/${artifact.id}`}
          className="flex-1 text-base font-semibold text-gray-900 hover:text-primary-600 dark:text-white dark:hover:text-primary-400"
        >
          {artifact.title}
        </Link>
        <VisibilityBadge artifact={artifact} onToggle={() => toggleVisibility(artifact)} />
        <FavoriteStar artifact={artifact} onToggle={() => toggleFavorite(artifact)} />
        <TtlMenu artifact={artifact} onSet={(h) => setTtl(artifact, h)} />
      </div>

      {artifact.description && (
        <p className="mb-3 line-clamp-2 text-sm text-gray-500 dark:text-gray-400">{artifact.description}</p>
      )}

      <p className="mb-4 text-xs text-gray-400 dark:text-gray-500">
        {formatDateTime(artifact.createdAt)} · {artifact.id}
      </p>

      <div className="mt-auto">{renderActions(artifact)}</div>
    </div>
  );

  const renderRow = (artifact: ArtifactMeta) => (
    <div
      key={artifact.id}
      className={`flex items-center gap-3 rounded-lg border bg-white px-4 py-3 transition-colors hover:bg-gray-50 dark:bg-gray-900 dark:hover:bg-gray-800/60 ${
        selected.has(artifact.id)
          ? 'border-primary-400 ring-1 ring-primary-400 dark:border-primary-500'
          : 'border-gray-200 dark:border-gray-800'
      }`}
    >
      <SelectCheckbox
        checked={selected.has(artifact.id)}
        onToggle={() => toggleSelect(artifact.id)}
        label={`${artifact.title} 선택`}
      />
      <div className="min-w-0 flex-1">
        <Link
          href={`/artifact/${artifact.id}`}
          className="block truncate text-sm font-semibold text-gray-900 hover:text-primary-600 dark:text-white dark:hover:text-primary-400"
        >
          {artifact.title}
        </Link>
        {(artifact.summary || artifact.description) && (
          <p className="truncate text-xs text-gray-400 dark:text-gray-500">
            {artifact.summary || artifact.description}
          </p>
        )}
      </div>
      <span className="hidden shrink-0 text-xs text-gray-400 dark:text-gray-500 md:block">
        {formatDateTime(artifact.createdAt)}
      </span>
      <VisibilityBadge artifact={artifact} onToggle={() => toggleVisibility(artifact)} />
      <FavoriteStar artifact={artifact} onToggle={() => toggleFavorite(artifact)} />
      <TtlMenu artifact={artifact} onSet={(h) => setTtl(artifact, h)} />
      <div className="hidden shrink-0 sm:block">{renderActions(artifact)}</div>
    </div>
  );

  return (
    <div>
      {/* 툴바: 정렬 + 뷰 전환 */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          정렬
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>

        <button
          onClick={() => setFavOnly((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            favOnly
              ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
              : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800'
          }`}
        >
          <Star className="h-3.5 w-3.5" fill={favOnly ? 'currentColor' : 'none'} />
          즐겨찾기만
        </button>

        <button
          onClick={() => setExpiredOnly((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            expiredOnly
              ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400'
              : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800'
          }`}
        >
          <Timer className="h-3.5 w-3.5" />
          만료만
        </button>

        <button
          onClick={toggleSelectAll}
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-400 dark:hover:bg-gray-800"
        >
          {allSelected ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
          전체 선택
        </button>

        <div className="ml-auto flex overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
          <button
            onClick={() => setViewMode('list')}
            aria-label="리스트 뷰"
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'list'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                : 'bg-white text-gray-500 hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800'
            }`}
          >
            <ListIcon className="h-3.5 w-3.5" /> 리스트
          </button>
          <button
            onClick={() => setViewMode('card')}
            aria-label="카드 뷰"
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'card'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-gray-900'
                : 'bg-white text-gray-500 hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-400 dark:hover:bg-gray-800'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> 카드
          </button>
        </div>
      </div>

      {/* 일괄 삭제 바 */}
      {selected.size > 0 && (
        <div className="sticky top-2 z-10 mb-4 flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 dark:border-red-900/50 dark:bg-red-900/20">
          <span className="text-xs font-medium text-red-700 dark:text-red-400">{selected.size}개 선택됨</span>
          <button
            onClick={() => setSelected(new Set())}
            className="text-xs text-gray-500 underline-offset-2 hover:underline dark:text-gray-400"
          >
            선택 해제
          </button>
          <button
            onClick={bulkDelete}
            disabled={isBulkDeleting}
            className="ml-auto flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {isBulkDeleting ? '삭제 중...' : '선택 항목 삭제'}
          </button>
        </div>
      )}

      {/* 그룹별 렌더링 (필터로 비면 툴바는 유지 — 필터 해제할 수 있어야 함) */}
      {sorted.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-sm text-gray-500 dark:text-gray-400">필터에 해당하는 항목이 없습니다.</p>
          <button
            onClick={() => {
              setFavOnly(false);
              setExpiredOnly(false);
            }}
            className="mt-2 text-xs text-primary-600 underline-offset-2 hover:underline dark:text-primary-400"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map((group) => (
            <section key={group.key}>
              {group.label && (
                <div className="mb-3 flex items-baseline gap-2">
                  <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">{group.label}</h2>
                  <span className="text-xs text-gray-400 dark:text-gray-500">{group.items.length}개</span>
                </div>
              )}
              {viewMode === 'card' ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map(renderCard)}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {group.items.map(renderRow)}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}