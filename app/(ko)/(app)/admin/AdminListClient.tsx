'use client';

import { useState, useRef, useEffect, Fragment } from 'react';
import Link from 'next/link';
import { formatDate } from 'pliny/utils/formatDate';
import siteMetadata from '@/data/siteMetadata';
import { Post } from '@/lib/types';
import { Dialog, Transition } from '@headlessui/react';

import { useAuth } from '@/lib/auth/AuthContext';
import NextImage from 'next/image';
import { Pin } from 'lucide-react';

export default function AdminListClient() {
  const { user, logout } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pinningSlug, setPinningSlug] = useState<string | null>(null);
  const isHandlingDelete = useRef(false);
  const instanceId = useRef(Math.random().toString(36).substring(7));

  // Engagement stats (read-only)
  const [engagementStats, setEngagementStats] = useState<Record<string, { likes: number }>>({});

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!user) return;
    const fetchPosts = async () => {
      try {
        setIsLoading(true);
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/posts', {
          headers: {
            Authorization: `Bearer ${token}`
          }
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

  // Fetch engagement stats when posts are loaded
  useEffect(() => {
    if (!user || posts.length === 0) return;
    const fetchEngagement = async () => {
      try {
        const slugs = posts.map((p) => p.slug).join(',');
        const res = await fetch(`/api/engagement/stats?slugs=${encodeURIComponent(slugs)}`);
        if (res.ok) {
          const data = await res.json();
          setEngagementStats(data.stats || {});
        }
      } catch (error) {
        console.error('Error fetching engagement stats:', error);
      }
    };
    fetchEngagement();
  }, [user, posts]);

  const openDeleteModal = (e: React.MouseEvent, slug: string) => {
    e.preventDefault();
    e.stopPropagation();
    console.log(`[${instanceId.current}] openDeleteModal triggered for:`, slug);
    setDeletingSlug(slug);
    setShowConfirmModal(true);
  };

  const closeDeleteModal = () => {
    if (isDeleting) return;
    setShowConfirmModal(false);
    setDeletingSlug(null);
  };

  // 탭 필터 상태
  type TabType = 'all' | 'published' | 'draft';
  const [activeTab, setActiveTab] = useState<TabType>('all');

  const filteredPosts = posts.filter((post) => {
    if (activeTab === 'all') return post.status !== 'deleted';
    if (activeTab === 'published') return post.status === 'published';
    if (activeTab === 'draft')
      return post.status !== 'published' && post.status !== 'deleted';
    return post.status !== 'deleted';
  });

  // 집필 사이클 상태 (draft와 동일하게 "미전시" 탭에 묶임)
  const WRITING_STATUSES = ['ai-polishing', 'human-review', 'approved'] as const;

  const getDisplayStatus = (post: Post) => {
    if (post.status === 'draft') return 'draft';
    if (post.status === 'ai-polishing') return 'ai-polishing';
    if (post.status === 'human-review') return 'human-review';
    if (post.status === 'approved') return 'approved';
    if (new Date(post.date).getTime() > Date.now()) return 'scheduled';
    return 'published';
  };

  const toggleStatus = async (post: Post) => {
    try {
      // 집필 사이클 상태에서는 게시로 승격, 그 외에는 draft/published 토글
      const newStatus =
        post.status === 'draft' || (WRITING_STATUSES as readonly string[]).includes(post.status || '')
          ? 'published'
          : 'draft';

      const token = await user?.getIdToken();
      const res = await fetch('/api/blog/status', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ slug: post.slug, status: newStatus }),
      });

      if (res.ok) {
        setPosts(posts.map(p => p.slug === post.slug ? { ...p, status: newStatus } : p));
      } else {
        alert('상태 변경에 실패했습니다.');
      }
    } catch (error) {
      console.error('Error toggling status:', error);
      alert('오류가 발생했습니다.');
    }
  };

  const togglePin = async (post: Post) => {
    try {
      setPinningSlug(post.slug);
      const token = await user?.getIdToken();
      const res = await fetch('/api/admin/post-meta', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ slug: post.slug, pinned: !post.pinned }),
      });

      if (res.ok) {
        // 함수형 업데이트: 캡처된 posts 기준이면 다른 글을 빠르게 토글할 때
        // 먼저 끝난 쪽의 UI 상태가 되돌아갈 수 있다
        setPosts((prev) =>
          prev.map((p) => (p.slug === post.slug ? { ...p, pinned: !post.pinned } : p))
        );
      } else {
        const error = await res.json().catch(() => ({}));
        alert(error.error || '작가 추천 상태 변경에 실패했습니다.');
      }
    } catch (error) {
      console.error('Error toggling pin:', error);
      alert('오류가 발생했습니다.');
    } finally {
      setPinningSlug(null);
    }
  };

  const confirmDelete = async () => {
    if (!deletingSlug || isHandlingDelete.current) return;

    const slug = deletingSlug;
    console.log(`[${instanceId.current}] confirmDelete started for:`, slug);
    isHandlingDelete.current = true;
    setIsDeleting(true);

    try {
      const token = await user?.getIdToken();
      const res = await fetch('/api/blog/delete', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ slug }),
      });

      console.log(`[${instanceId.current}] DELETE response:`, res.status);

      if (res.ok) {
        setPosts((prevPosts) => prevPosts.filter((p) => p.slug !== slug));
        setShowConfirmModal(false);
        setDeletingSlug(null);
        // Using a short timeout to ensure modal is closed before alert
        setTimeout(() => alert('포스트가 성공적으로 삭제되었습니다.'), 100);
      } else {
        const error = await res.json();
        alert(`삭제 실패: ${error.error}`);
      }
    } catch (err) {
      console.error('Error during deletion:', err);
      alert('삭제 중 오류가 발생했습니다.');
    } finally {
      setIsDeleting(false);
      isHandlingDelete.current = false;
      console.log(`[${instanceId.current}] confirmDelete finished for:`, slug);
    }
  };

  if (!mounted) return null;

  return (
    <div className="relative space-y-6">
      <div className="flex items-center justify-between">
        {/* 탭 필터 - 더 넓은 여백과 브랜드 컬러 적용 */}
        <div className="flex space-x-2 rounded-xl bg-gray-100/50 p-1.5 dark:bg-gray-800/50 w-fit border border-gray-200 dark:border-gray-700">
          {(['all', 'published', 'draft'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`
                px-6 py-2 text-sm font-semibold rounded-lg transition-all duration-200
                ${activeTab === tab
                  ? 'bg-black text-white dark:bg-white dark:text-black shadow-lg shadow-black/10'
                  : 'text-gray-500 hover:text-black dark:hover:text-white hover:bg-white/50 dark:hover:bg-gray-700/50'
                }
              `}
            >
              {tab === 'all' && '전체'}
              {tab === 'published' && '발행됨'}
              {tab === 'draft' && '초안'}
            </button>
          ))}
        </div>

        <Link
          href="/admin/editor"
          className="rounded-lg bg-black px-5 py-2.5 text-sm font-bold text-white transition-all hover:bg-gray-800 dark:bg-white dark:text-black dark:hover:bg-gray-100 shadow-lg shadow-black/10 active:scale-95"
        >
          New Post
        </Link>
      </div>

      <div className="w-full">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 dark:border-gray-800 text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400">
            <tr>
              <th className="px-6 py-4 font-bold">Title</th>
              <th className="px-6 py-4 font-bold">Date</th>
              <th className="px-6 py-4 font-bold">Likes</th>
              <th className="px-6 py-4 font-bold">Tags</th>
              <th className="px-6 py-4 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-400 dark:text-gray-500 italic">
                  <div className="flex justify-center flex-row items-center gap-2">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-gray-400 border-t-transparent"></span>
                    포스트를 불러오는 중입니다...
                  </div>
                </td>
              </tr>
            ) : filteredPosts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-400 dark:text-gray-500 italic">
                  {activeTab === 'all'
                    ? '포스트가 없습니다.'
                    : activeTab === 'published'
                      ? '발행된 포스트가 없습니다.'
                      : '작성 중인 초안이 없습니다.'}
                </td>
              </tr>
            ) : (
              filteredPosts.map((post) => (
                <tr
                  key={post.slug}
                  className="group hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors"
                >
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-3">
                      <div className="text-base font-bold text-gray-900 dark:text-gray-100">
                        <Link
                          href={`/blog/${post.category || 'dev'}/${post.slug}`}
                          className="hover:underline underline-offset-4 decoration-1 decoration-gray-400"
                        >
                          {post.title}
                        </Link>
                      </div>
                      {post.pinned && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:border-amber-600/50 dark:bg-amber-900/20 dark:text-amber-400">
                          <Pin className="h-3 w-3" />
                          추천
                        </span>
                      )}
                      {getDisplayStatus(post) === 'draft' && (
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleStatus(post);
                          }}
                          className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-gray-300 dark:border-gray-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                        >
                          <span className="mr-1 h-1.5 w-1.5 rounded-full bg-gray-400"></span>
                          비전시 (Draft)
                        </button>
                      )}
                      {(getDisplayStatus(post) === 'ai-polishing' ||
                        getDisplayStatus(post) === 'human-review' ||
                        getDisplayStatus(post) === 'approved') && (
                        <button
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleStatus(post);
                          }}
                          className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                            getDisplayStatus(post) === 'ai-polishing'
                              ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-600/50 dark:bg-blue-900/20 dark:text-blue-400 dark:hover:bg-blue-900/40'
                              : getDisplayStatus(post) === 'human-review'
                                ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-600/50 dark:bg-amber-900/20 dark:text-amber-400 dark:hover:bg-amber-900/40'
                                : 'border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-purple-600/50 dark:bg-purple-900/20 dark:text-purple-400 dark:hover:bg-purple-900/40'
                          }`}
                          title="클릭하면 전시로 승격됩니다"
                        >
                          <span
                            className={`mr-1 h-1.5 w-1.5 rounded-full ${
                              getDisplayStatus(post) === 'ai-polishing'
                                ? 'bg-blue-500'
                                : getDisplayStatus(post) === 'human-review'
                                  ? 'bg-amber-500'
                                  : 'bg-purple-500'
                            }`}
                          ></span>
                          {getDisplayStatus(post) === 'ai-polishing'
                            ? 'AI 작업 중'
                            : getDisplayStatus(post) === 'human-review'
                              ? '검토 대기'
                              : '승인됨'}
                        </button>
                      )}
                      {getDisplayStatus(post) === 'scheduled' && (
                        <div className="group/status relative flex">
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleStatus(post);
                            }}
                            className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-yellow-300 bg-yellow-50 dark:border-yellow-600/50 dark:bg-yellow-900/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-700 dark:text-yellow-400 hover:bg-yellow-100 dark:hover:bg-yellow-900/40 transition-colors"
                          >
                            <span className="mr-1 h-1.5 w-1.5 rounded-full bg-yellow-500"></span>
                            예약됨
                          </button>
                          <div className="absolute bottom-full left-1/2 z-50 mb-1.5 hidden w-max -translate-x-1/2 group-hover/status:block">
                            <div className="relative rounded-md bg-gray-900 px-2.5 py-1.5 text-center text-[10px] font-medium leading-relaxed text-white shadow-xl dark:bg-gray-100 dark:text-black">
                              예정: {formatDate(post.date, siteMetadata.locale)}{' '}
                              {new Date(post.date).toLocaleTimeString(siteMetadata.locale, {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                              <div className="absolute left-1/2 top-full -translate-x-1/2 border-[5px] border-transparent border-t-gray-900 dark:border-t-gray-100"></div>
                            </div>
                          </div>
                        </div>
                      )}
                      {getDisplayStatus(post) === 'published' && (
                        <div className="group/status relative flex">
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleStatus(post);
                            }}
                            className="inline-flex shrink-0 whitespace-nowrap items-center rounded-full border border-green-300 bg-green-50 dark:border-green-600/50 dark:bg-green-900/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/40 transition-colors"
                          >
                            <span className="mr-1 h-1.5 w-1.5 rounded-full bg-green-500"></span>
                            전시 중
                          </button>
                          <div className="absolute bottom-full left-1/2 z-50 mb-1.5 hidden w-max -translate-x-1/2 group-hover/status:block">
                            <div className="relative rounded-md bg-gray-900 px-2.5 py-1.5 text-center text-[10px] font-medium leading-relaxed text-white shadow-xl dark:bg-gray-100 dark:text-black">
                              전시: {formatDate(post.date, siteMetadata.locale)}{' '}
                              {new Date(post.date).toLocaleTimeString(siteMetadata.locale, {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                              <div className="absolute left-1/2 top-full -translate-x-1/2 border-[5px] border-transparent border-t-gray-900 dark:border-t-gray-100"></div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 font-mono text-xs text-gray-400">
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                        {post.category || 'dev'}
                      </span>
                      <span>{post.slug}</span>
                    </div>
                  </td>
                  <td className="px-6 py-5 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      {post.createdAt ? formatDate(post.createdAt, siteMetadata.locale) : formatDate(post.date, siteMetadata.locale)}
                    </div>
                  </td>
                  <td className="px-6 py-5 whitespace-nowrap">
                    <span className="text-sm font-bold text-pink-500">
                      ♥ {engagementStats[post.slug]?.likes ?? 0}
                    </span>
                  </td>
                  <td className="px-6 py-5">
                    <div className="flex flex-wrap gap-1.5">
                      {post.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold text-gray-500 bg-gray-100 dark:bg-gray-800 dark:text-gray-400 border border-transparent rounded uppercase"
                        >
                          {tag}
                        </span>
                      ))}
                      {post.tags.length > 3 && (
                        <div className="relative group/tooltip">
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-bold text-gray-400 bg-gray-50 dark:bg-gray-900 dark:text-gray-500 border border-gray-200 dark:border-gray-800 rounded cursor-help">
                            +{post.tags.length - 3}
                          </span>
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden w-max max-w-[200px] group-hover/tooltip:block z-50">
                            <div className="relative bg-gray-900 dark:bg-gray-100 text-white dark:text-black text-[10px] font-medium leading-relaxed rounded-md py-1.5 px-2.5 shadow-xl text-center break-words">
                              <div className="flex flex-wrap gap-1 justify-center">
                                {post.tags.slice(3).map(t => (
                                  <span key={`hidden-${t}`} className="inline-flex px-1.5 py-0.5 bg-gray-800 dark:bg-gray-200 rounded text-[9px] font-bold uppercase">{t}</span>
                                ))}
                              </div>
                              {/* 꼬리 (말풍선) */}
                              <div className="absolute top-full left-1/2 -translate-x-1/2 border-[5px] border-transparent border-t-gray-900 dark:border-t-gray-100"></div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-5 text-right">
                    <div className="flex justify-end items-center gap-4">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          togglePin(post);
                        }}
                        disabled={pinningSlug === post.slug}
                        className={`transition-colors disabled:opacity-30 ${
                          post.pinned
                            ? 'text-amber-500 hover:text-amber-600'
                            : 'text-gray-400 hover:text-black dark:hover:text-white'
                        }`}
                        title={post.pinned ? '작가 추천에서 해제' : '작가 추천에 표시 (최대 3개)'}
                        aria-label={post.pinned ? '작가 추천에서 해제' : '작가 추천에 표시'}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                      <Link
                        href={`/admin/editor?slug=${post.slug}`}
                        className="text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white font-bold text-xs uppercase tracking-tighter"
                      >
                        Edit
                      </Link>
                      <button
                        onClick={(e) => openDeleteModal(e, post.slug)}
                        disabled={isDeleting && deletingSlug === post.slug}
                        className="text-gray-400 hover:text-red-500 dark:hover:text-red-400 font-bold text-xs uppercase tracking-tighter transition-colors disabled:opacity-30"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-gray-400 dark:text-gray-500">
          작가 추천(최대 3개)은 메인 '작가 추천' 섹션에 표시되고, 최신 글 목록에서는
          제외됩니다. 미전시(Draft) 글은 추천으로 지정할 수 있으나 메인에는 표시되지
          않습니다.
        </p>
      </div>

      {/* Custom Confirmation Modal using Headless UI Dialog (Portal) */}
      <Transition appear show={showConfirmModal} as={Fragment}>
        <Dialog as="div" className="relative z-[100]" onClose={closeDeleteModal}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-2xl bg-white p-6 text-left align-middle shadow-2xl transition-all dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                  <Dialog.Title
                    as="h3"
                    className="text-xl font-bold leading-6 text-gray-900 dark:text-white mb-2"
                  >
                    포스트 삭제
                  </Dialog.Title>
                  <div className="mt-2">
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      정말로 <span className="font-semibold text-red-500">"{deletingSlug}"</span> 포스트를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.
                    </p>
                  </div>

                  <div className="mt-6 flex justify-end space-x-3">
                    <button
                      type="button"
                      className="rounded-lg px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800 transition-colors outline-none"
                      onClick={closeDeleteModal}
                      disabled={isDeleting}
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50 shadow-lg shadow-red-500/20 transition-all active:scale-95 outline-none"
                      onClick={confirmDelete}
                      disabled={isDeleting}
                    >
                      {isDeleting ? '삭제 중...' : '삭제하기'}
                    </button>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
}
