'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { formatDate } from 'pliny/utils/formatDate';
import siteMetadata from '@/data/siteMetadata';
import { Post } from '@/lib/types';
import { sortPinnedPosts } from '@/lib/pinOrder';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Pin, PinOff, Search } from 'lucide-react';

const MAX_PINNED_POSTS = 3;

type Container = 'pinned' | 'unpinned';

/** row 단위로 dnd-kit sortable을 감싼 행. pin/unpin 버튼과 상태를 props로 받는다. */
function SortableRow({
  post,
  container,
  children,
}: {
  post: Post;
  container: Container;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: post.slug,
    data: { container },
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-3 rounded-xl border bg-white px-4 py-3 dark:bg-gray-900 ${
        isDragging
          ? 'z-50 border-amber-400 shadow-lg dark:border-amber-500'
          : 'border-gray-200 dark:border-gray-700'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="shrink-0 cursor-grab touch-none text-gray-400 hover:text-gray-600 active:cursor-grabbing dark:hover:text-gray-300"
        aria-label="드래그로 순서 변경"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      {children}
    </div>
  );
}

export default function PinManagerClient() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  useEffect(() => {
    if (!user) return;
    const fetchPosts = async () => {
      try {
        setIsLoading(true);
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/posts', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setPosts(data.posts || []);
        } else {
          console.error('Failed to fetch admin posts');
        }
      } catch (error) {
        console.error('Error fetching admin posts:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchPosts();
  }, [user]);

  const visiblePosts = useMemo(
    () => posts.filter((p) => p.status !== 'deleted'),
    [posts]
  );

  // pin 그룹: pinnedAt 내림차순(최근 pin이 위). 홈 표시 순서와 동일한 규칙.
  const pinnedPosts = useMemo(
    () => sortPinnedPosts(visiblePosts.filter((p) => p.pinned === true)),
    [visiblePosts]
  );

  // 일반 그룹: 기본 최신순 + 제목/slug 검색 필터
  const unpinnedPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visiblePosts
      .filter((p) => p.pinned !== true)
      .filter(
        (p) =>
          !q ||
          p.title.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q)
      )
      .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
  }, [visiblePosts, query]);

  const pinnedIds = useMemo(() => pinnedPosts.map((p) => p.slug), [pinnedPosts]);
  const unpinnedIds = useMemo(() => unpinnedPosts.map((p) => p.slug), [unpinnedPosts]);

  const containerOf = (id: string): Container | null => {
    if (pinnedIds.includes(id)) return 'pinned';
    if (unpinnedIds.includes(id)) return 'unpinned';
    return null;
  };

  const postMeta = async (slug: string, pinned: boolean) => {
    const token = await user?.getIdToken();
    const res = await fetch('/api/admin/post-meta', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ slug, pinned }),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw new Error(error.error || '고정 상태 변경에 실패했습니다.');
    }
  };

  const saveOrder = async (orderedSlugs: string[]) => {
    setIsSavingOrder(true);
    try {
      const token = await user?.getIdToken();
      const res = await fetch('/api/admin/pins/reorder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ slugs: orderedSlugs }),
      });
      if (!res.ok) {
        const error = await res.json().catch(() => ({}));
        throw new Error(error.error || '순서 저장에 실패했습니다.');
      }
      // 저장한 순서대로 pinnedAt을 로컬 상태에도 반영 (홈 정렬과 일치)
      const baseMs = Date.now();
      setPosts((prev) =>
        prev.map((p) => {
          const idx = orderedSlugs.indexOf(p.slug);
          if (idx === -1) return p;
          return { ...p, pinnedAt: new Date(baseMs - idx * 1000).toISOString() };
        })
      );
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handlePin = async (post: Post) => {
    if (pinnedPosts.length >= MAX_PINNED_POSTS) {
      alert(`메인 고정은 최대 ${MAX_PINNED_POSTS}개까지 가능합니다.`);
      return;
    }
    try {
      setBusySlug(post.slug);
      await postMeta(post.slug, true);
      setPosts((prev) =>
        prev.map((p) =>
          p.slug === post.slug
            ? { ...p, pinned: true, pinnedAt: new Date().toISOString() }
            : p
        )
      );
    } catch (error) {
      alert(error instanceof Error ? error.message : '오류가 발생했습니다.');
    } finally {
      setBusySlug(null);
    }
  };

  const handleUnpin = async (post: Post) => {
    try {
      setBusySlug(post.slug);
      await postMeta(post.slug, false);
      setPosts((prev) =>
        prev.map((p) =>
          p.slug === post.slug ? { ...p, pinned: false, pinnedAt: undefined } : p
        )
      );
    } catch (error) {
      alert(error instanceof Error ? error.message : '오류가 발생했습니다.');
    } finally {
      setBusySlug(null);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const from = containerOf(String(active.id));
    const to = containerOf(String(over.id));
    if (!from || !to) return;

    const activePost = posts.find((p) => p.slug === active.id);
    if (!activePost) return;

    try {
      if (from === 'pinned' && to === 'pinned') {
        // pin 그룹 내 순서 변경 → 타임스탬프 재계산 저장
        const oldIndex = pinnedIds.indexOf(String(active.id));
        const newIndex = pinnedIds.indexOf(String(over.id));
        const next = arrayMove(pinnedIds, oldIndex, newIndex);
        setPosts((prev) => {
          const baseMs = Date.now();
          return prev.map((p) => {
            const idx = next.indexOf(p.slug);
            if (idx === -1) return p;
            return { ...p, pinnedAt: new Date(baseMs - idx * 1000).toISOString() };
          });
        });
        await saveOrder(next);
      } else if (from === 'unpinned' && to === 'pinned') {
        // 일반 → pin 그룹 드래그: pin 후 드롭 위치 순서로 저장
        if (pinnedPosts.length >= MAX_PINNED_POSTS) {
          alert(`메인 고정은 최대 ${MAX_PINNED_POSTS}개까지 가능합니다.`);
          return;
        }
        setBusySlug(String(active.id));
        await postMeta(String(active.id), true);
        const overIndex = pinnedIds.indexOf(String(over.id));
        const next = [
          ...pinnedIds.slice(0, overIndex),
          String(active.id),
          ...pinnedIds.slice(overIndex),
        ];
        setPosts((prev) =>
          prev.map((p) =>
            p.slug === active.id
              ? { ...p, pinned: true, pinnedAt: new Date().toISOString() }
              : p
          )
        );
        await saveOrder(next);
      } else if (from === 'pinned' && to === 'unpinned') {
        // pin 그룹 → 일반 드래그: 고정 해제
        await handleUnpin(activePost);
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : '오류가 발생했습니다.');
      // 실패 시 서버 상태를 기준으로 되돌리기 위해 재조회
      window.location.reload();
    } finally {
      setBusySlug(null);
    }
  };

  const renderRowContent = (post: Post, container: Container) => (
    <>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-bold text-gray-900 dark:text-gray-100">
          {post.title}
        </div>
        <div className="mt-0.5 flex items-center gap-2 font-mono text-xs text-gray-400">
          <span className="rounded bg-blue-100 px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
            {post.category || 'dev'}
          </span>
          <span className="truncate">{post.slug}</span>
          <span className="shrink-0 font-sans">
            {formatDate(post.date, siteMetadata.locale)}
          </span>
          {post.status !== 'published' && (
            <span className="shrink-0 rounded-full border border-gray-300 px-1.5 py-0.5 font-sans text-[10px] font-bold text-gray-500 dark:border-gray-600 dark:text-gray-400">
              미전시
            </span>
          )}
        </div>
      </div>
      {container === 'pinned' ? (
        <button
          type="button"
          onClick={() => handleUnpin(post)}
          disabled={busySlug === post.slug || isSavingOrder}
          className="shrink-0 rounded-lg p-2 text-amber-500 transition-colors hover:bg-amber-50 disabled:opacity-30 dark:hover:bg-amber-900/20"
          title="고정 해제"
          aria-label="고정 해제"
        >
          <PinOff className="h-4 w-4" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => handlePin(post)}
          disabled={
            busySlug === post.slug ||
            isSavingOrder ||
            pinnedPosts.length >= MAX_PINNED_POSTS
          }
          className="shrink-0 rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-black disabled:opacity-30 dark:hover:bg-gray-800 dark:hover:text-white"
          title={
            pinnedPosts.length >= MAX_PINNED_POSTS
              ? `고정은 최대 ${MAX_PINNED_POSTS}개까지 가능합니다`
              : '고정'
          }
          aria-label="고정"
        >
          <Pin className="h-4 w-4" />
        </button>
      )}
    </>
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-12 text-gray-400">
        <div className="flex items-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-400 border-t-transparent"></span>
          포스트를 불러오는 중입니다...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">고정 관리</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          메인 &lsquo;최근 글&rsquo; 맨 위에 고정할 글을 관리합니다. 위 그룹에서 드래그로 표시
          순서를 바꿀 수 있고, 아래 그룹에서 위로 드래그하면 고정됩니다. 최대{' '}
          {MAX_PINNED_POSTS}개. 미전시(Draft) 글은 고정할 수 있으나 메인에는 표시되지 않습니다.
        </p>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        {/* pin 그룹 */}
        <section>
          <div className="mb-3 flex items-center gap-2">
            <Pin className="h-4 w-4 text-amber-500" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
              고정된 글 ({pinnedPosts.length}/{MAX_PINNED_POSTS})
            </h2>
          </div>
          {pinnedPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-400 dark:border-gray-700">
              고정된 글이 없습니다. 아래 목록에서 고정 버튼을 누르거나 위로 드래그해 주세요.
            </div>
          ) : (
            <SortableContext items={pinnedIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {pinnedPosts.map((post) => (
                  <SortableRow key={post.slug} post={post} container="pinned">
                    {renderRowContent(post, 'pinned')}
                  </SortableRow>
                ))}
              </div>
            </SortableContext>
          )}
          {isSavingOrder && (
            <p className="mt-2 text-xs text-gray-400">순서를 저장하는 중...</p>
          )}
        </section>

        {/* 일반 그룹 */}
        <section>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300">
              전체 글 ({unpinnedPosts.length})
            </h2>
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="제목 또는 slug 검색"
                className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
              />
            </div>
          </div>
          {unpinnedPosts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-400 dark:border-gray-700">
              {query ? '검색 결과가 없습니다.' : '표시할 글이 없습니다.'}
            </div>
          ) : (
            <SortableContext items={unpinnedIds} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {unpinnedPosts.map((post) => (
                  <SortableRow key={post.slug} post={post} container="unpinned">
                    {renderRowContent(post, 'unpinned')}
                  </SortableRow>
                ))}
              </div>
            </SortableContext>
          )}
        </section>
      </DndContext>

      <p className="text-xs text-gray-400 dark:text-gray-500">
        고정 상태는 대시보드 목록에서도 토글할 수 있습니다.{' '}
        <Link href="/admin" className="underline underline-offset-2 hover:text-gray-600">
          대시보드로 이동
        </Link>
      </p>
    </div>
  );
}