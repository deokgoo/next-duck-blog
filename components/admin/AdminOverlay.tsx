'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Wand2,
  X,
  FileText,
  Settings,
  ExternalLink,
  Loader2,
  Check,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import LayoutThumbnailPicker from '@/components/editor/LayoutThumbnailPicker';
import {
  buildPostMetaState,
  diffPostMeta,
  diffSettings,
  parsePostContext,
  parseTagsText,
  type PostContext,
  type PostMetaForm,
  type PostMetaOriginal,
  type SiteSettings,
} from '@/lib/adminOverlay';

type PostMeta = PostMetaForm;

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'published', label: '전시 중' },
  { value: 'draft', label: '미전시 (Draft)' },
  { value: 'ai-polishing', label: 'AI 작업 중' },
  { value: 'human-review', label: '검토 대기' },
  { value: 'approved', label: '승인됨' },
];

export default function AdminOverlay() {
  const { user, isAuthorized } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'post' | 'settings'>('post');

  // 포스트 편집 상태
  const [postMeta, setPostMeta] = useState<PostMeta | null>(null);
  const [postOriginal, setPostOriginal] = useState<PostMetaOriginal | null>(null);
  // postMeta가 어느 slug의 것인지 함께 저장해 다른 포스트에 쓰는 사고를 막는다
  const [postMetaSlug, setPostMetaSlug] = useState<string | null>(null);
  const [tagsText, setTagsText] = useState('');
  const [postLoading, setPostLoading] = useState(false);
  const [postSaving, setPostSaving] = useState(false);
  const [postMessage, setPostMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // 사이트 설정 상태
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [settingsOriginal, setSettingsOriginal] = useState<SiteSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const postContext = parsePostContext(pathname);

  // admin 영역에서는 오버레이 숨김 (/administrator 같은 경로는 제외)
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');

  // 로드 세대 토큰: 늦게 도착한 이전 요청 응답이 현재 화면을 덮지 않게 한다
  const postLoadSeq = useRef(0);
  const settingsLoadSeq = useRef(0);

  const authFetch = async (url: string, init: RequestInit = {}) => {
    const token = await user?.getIdToken();
    return fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
  };

  const loadPostMeta = useCallback(
    async (context: PostContext) => {
      const seq = ++postLoadSeq.current;
      setPostLoading(true);
      setPostMessage(null);
      // 이전 포스트 메타가 남아 다른 slug에 저장되는 것을 막는다
      setPostMeta(null);
      setPostOriginal(null);
      setPostMetaSlug(null);
      try {
        const res = await authFetch(`/api/admin/post?slug=${encodeURIComponent(context.slug)}`);
        if (seq !== postLoadSeq.current) return;
        if (res.ok) {
          const data = await res.json();
          if (seq !== postLoadSeq.current) return;
          // 원본 값을 그대로 보존한다. 없는 필드를 기본값으로 채워 저장하면
          // status 없는 레거시 글이 draft로 내려가는 사고가 난다.
          const { original, form } = buildPostMetaState(data.post);
          setPostOriginal(original);
          setPostMeta(form);
          setPostMetaSlug(context.slug);
          setTagsText(form.tags.join(', '));
        } else {
          setPostMessage({ type: 'error', text: '포스트 정보를 불러오지 못했습니다.' });
        }
      } catch (error) {
        if (seq !== postLoadSeq.current) return;
        console.error('Error loading post meta:', error);
        setPostMessage({ type: 'error', text: '오류가 발생했습니다.' });
      } finally {
        if (seq === postLoadSeq.current) setPostLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user]
  );

  const loadSettings = useCallback(async () => {
    const seq = ++settingsLoadSeq.current;
    setSettingsLoading(true);
    setSettingsMessage(null);
    try {
      const res = await authFetch('/api/admin/settings');
      if (seq !== settingsLoadSeq.current) return;
      if (res.ok) {
        const data = await res.json();
        if (seq !== settingsLoadSeq.current) return;
        setSettings(data.settings);
        setSettingsOriginal(data.settings);
      } else {
        setSettingsMessage({ type: 'error', text: '설정을 불러오지 못했습니다.' });
      }
    } catch (error) {
      if (seq !== settingsLoadSeq.current) return;
      console.error('Error loading settings:', error);
      setSettingsMessage({ type: 'error', text: '오류가 발생했습니다.' });
    } finally {
      if (seq === settingsLoadSeq.current) setSettingsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // 탭/경로에 따라 데이터 로드
  useEffect(() => {
    if (!open || !isAuthorized) return;
    if (tab === 'post' && postContext) {
      loadPostMeta(postContext);
    } else if (tab === 'settings') {
      // 탭 진입마다 다시 로드해 stale한 설정으로 덮어쓰지 않는다
      loadSettings();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, pathname, isAuthorized]);

  // admin 영역이거나 미인증이면 렌더링하지 않음 (훅 호출 이후에 위치)
  if (!isAuthorized || isAdminRoute) return null;

  const savePostMeta = async () => {
    if (!postContext || !postMeta || !postOriginal) return;
    if (postMetaSlug !== postContext.slug) return;
    const dirty = diffPostMeta(postOriginal, { ...postMeta, tags: parseTagsText(tagsText) });
    if (Object.keys(dirty).length === 0) {
      setPostMessage({ type: 'success', text: '변경 사항이 없습니다.' });
      return;
    }
    setPostSaving(true);
    setPostMessage(null);
    try {
      const res = await authFetch('/api/admin/post-meta', {
        method: 'PATCH',
        body: JSON.stringify({ slug: postContext.slug, ...dirty }),
      });
      if (res.ok) {
        setPostOriginal((prev) =>
          prev
            ? {
                ...prev,
                ...dirty,
                effectiveStatus: dirty.status ?? prev.effectiveStatus,
              }
            : prev
        );
        setPostMessage({ type: 'success', text: '저장되었습니다. 화면에 반영합니다...' });
        router.refresh();
      } else {
        const error = await res.json().catch(() => ({}));
        setPostMessage({ type: 'error', text: error.error || '저장에 실패했습니다.' });
      }
    } catch (error) {
      console.error('Error saving post meta:', error);
      setPostMessage({ type: 'error', text: '저장 중 오류가 발생했습니다.' });
    } finally {
      setPostSaving(false);
    }
  };

  const saveSettings = async () => {
    if (!settings || !settingsOriginal) return;
    const dirty = diffSettings(settingsOriginal, settings);
    if (Object.keys(dirty).length === 0) {
      setSettingsMessage({ type: 'success', text: '변경 사항이 없습니다.' });
      return;
    }
    setSettingsSaving(true);
    setSettingsMessage(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(dirty),
      });
      if (res.ok) {
        setSettingsOriginal(settings);
        setSettingsMessage({ type: 'success', text: '저장되었습니다. 화면에 반영합니다...' });
        router.refresh();
      } else {
        const error = await res.json().catch(() => ({}));
        setSettingsMessage({ type: 'error', text: error.error || '저장에 실패했습니다.' });
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      setSettingsMessage({ type: 'error', text: '저장 중 오류가 발생했습니다.' });
    } finally {
      setSettingsSaving(false);
    }
  };

  const bannerImage =
    postMeta && typeof postMeta.images === 'string'
      ? postMeta.images
      : Array.isArray(postMeta?.images)
        ? postMeta.images[0]
        : undefined;

  const inputClass =
    'mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-black focus:outline-none focus:ring-1 focus:ring-black dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:focus:border-white dark:focus:ring-white';

  return (
    <>
      {/* 플로팅 버튼 */}
      <button
        onClick={() => setOpen(true)}
        aria-label="관리자 편집 패널 열기"
        className="fixed bottom-6 right-6 z-[999] flex h-12 w-12 items-center justify-center rounded-full bg-black text-white shadow-xl shadow-black/20 transition-all hover:scale-105 hover:bg-gray-800 active:scale-95 dark:bg-white dark:text-black dark:hover:bg-gray-100"
      >
        <Wand2 className="h-5 w-5" />
      </button>

      {/* 드로어 패널 */}
      {open && (
        <div className="fixed inset-0 z-[1000]">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-gray-900">
            {/* 헤더 */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-gray-200 px-4 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <Wand2 className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                <span className="text-sm font-bold text-gray-900 dark:text-white">편집 패널</span>
              </div>
              <button
                onClick={() => setOpen(false)}
                aria-label="패널 닫기"
                className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 탭 */}
            <div className="flex shrink-0 border-b border-gray-200 px-4 dark:border-gray-800">
              <button
                onClick={() => setTab('post')}
                disabled={!postContext}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  tab === 'post'
                    ? 'border-black text-black dark:border-white dark:text-white'
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                포스트
              </button>
              <button
                onClick={() => setTab('settings')}
                className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  tab === 'settings'
                    ? 'border-black text-black dark:border-white dark:text-white'
                    : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                사이트 설정
              </button>
            </div>

            {/* 본문 */}
            <div className="flex-1 overflow-y-auto p-4">
              {/* 포스트 탭 */}
              {tab === 'post' &&
                (!postContext ? (
                  <p className="py-8 text-center text-sm text-gray-400 dark:text-gray-500">
                    포스트 페이지에서만 편집할 수 있습니다.
                  </p>
                ) : postLoading ? (
                  <div className="flex items-center justify-center py-12 text-gray-400">
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    불러오는 중...
                  </div>
                ) : postMeta && postMetaSlug === postContext.slug ? (
                  <div className="space-y-6">
                    {/* 메시지 */}
                    {postMessage && (
                      <div
                        className={`flex items-center gap-2 rounded-lg p-3 text-sm ${
                          postMessage.type === 'success'
                            ? 'bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                            : 'bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300'
                        }`}
                      >
                        {postMessage.type === 'success' ? (
                          <Check className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0" />
                        )}
                        {postMessage.text}
                      </div>
                    )}

                    {/* 포스트 정보 */}
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
                        {postContext.locale === 'ko' ? '' : `${postContext.locale} · `}
                        {postMeta.title}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-gray-400">{postContext.slug}</p>
                    </div>

                    {/* 레이아웃 전환 */}
                    <LayoutThumbnailPicker
                      selectedLayout={postMeta.layout}
                      bannerImageUrl={bannerImage}
                      onLayoutChange={(layout) =>
                        setPostMeta((prev) => (prev ? { ...prev, layout } : prev))
                      }
                    />

                    {/* 상태 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        상태
                      </label>
                      <select
                        value={postMeta.status}
                        onChange={(e) =>
                          setPostMeta((prev) => (prev ? { ...prev, status: e.target.value } : prev))
                        }
                        className={inputClass}
                      >
                        {STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 카테고리 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        카테고리
                      </label>
                      <input
                        type="text"
                        value={postMeta.category}
                        onChange={(e) =>
                          setPostMeta((prev) =>
                            prev ? { ...prev, category: e.target.value } : prev
                          )
                        }
                        placeholder="dev"
                        className={inputClass}
                      />
                    </div>

                    {/* 작가 추천 */}
                    <div>
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                        <input
                          type="checkbox"
                          checked={postMeta.pinned}
                          onChange={(e) =>
                            setPostMeta((prev) =>
                              prev ? { ...prev, pinned: e.target.checked } : prev
                            )
                          }
                          className="h-4 w-4 rounded border-gray-300 text-black focus:ring-black dark:border-gray-600 dark:bg-gray-800 dark:focus:ring-white"
                        />
                        작가 추천에 표시
                      </label>
                      <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                        메인 '작가 추천' 섹션에 표시되고 최신 글에서는 제외됩니다. 최대
                        3개이며, 미전시(Draft) 글은 메인에 나오지 않습니다.
                      </p>
                    </div>

                    {/* 태그 */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        태그 (쉼표 구분)
                      </label>
                      <input
                        type="text"
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        className={inputClass}
                      />
                    </div>

                    {/* 액션 */}
                    <div className="flex items-center gap-3 border-t border-gray-200 pt-4 dark:border-gray-800">
                      <button
                        onClick={savePostMeta}
                        disabled={postSaving || postMetaSlug !== postContext.slug}
                        className="flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-sm font-bold text-white transition-all hover:bg-gray-800 active:scale-95 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-gray-100"
                      >
                        {postSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {postSaving ? '저장 중...' : '저장 후 반영'}
                      </button>
                      <Link
                        href={`/admin/editor?slug=${encodeURIComponent(postContext.slug)}`}
                        className="flex items-center gap-1 text-xs font-medium text-gray-500 transition-colors hover:text-black dark:text-gray-400 dark:hover:text-white"
                      >
                        에디터에서 열기
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 py-8 text-center">
                    <p className="flex items-center justify-center gap-2 text-sm text-red-600 dark:text-red-400">
                      <AlertCircle className="h-4 w-4" />
                      {postMessage?.text || '포스트 정보를 불러오지 못했습니다.'}
                    </p>
                    <button
                      onClick={() => postContext && loadPostMeta(postContext)}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      다시 시도
                    </button>
                  </div>
                ))}

              {/* 설정 탭 */}
              {tab === 'settings' &&
                (settingsLoading ? (
                  <div className="flex items-center justify-center py-12 text-gray-400">
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    불러오는 중...
                  </div>
                ) : settings ? (
                  <div className="space-y-5">
                    {settingsMessage && (
                      <div
                        className={`flex items-center gap-2 rounded-lg p-3 text-sm ${
                          settingsMessage.type === 'success'
                            ? 'bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-300'
                            : 'bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300'
                        }`}
                      >
                        {settingsMessage.type === 'success' ? (
                          <Check className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0" />
                        )}
                        {settingsMessage.text}
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        블로그 제목
                      </label>
                      <input
                        type="text"
                        value={settings.blogTitle}
                        onChange={(e) =>
                          setSettings((prev) =>
                            prev ? { ...prev, blogTitle: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        블로그 설명
                      </label>
                      <textarea
                        rows={3}
                        value={settings.blogDescription}
                        onChange={(e) =>
                          setSettings((prev) =>
                            prev ? { ...prev, blogDescription: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        사이트 로고 URL
                      </label>
                      <input
                        type="text"
                        value={settings.siteLogo}
                        onChange={(e) =>
                          setSettings((prev) =>
                            prev ? { ...prev, siteLogo: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        파비콘 URL
                      </label>
                      <input
                        type="text"
                        value={settings.favicon}
                        onChange={(e) =>
                          setSettings((prev) =>
                            prev ? { ...prev, favicon: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                        소셜 배너 URL (OG)
                      </label>
                      <input
                        type="text"
                        value={settings.socialBanner}
                        onChange={(e) =>
                          setSettings((prev) =>
                            prev ? { ...prev, socialBanner: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      />
                    </div>

                    <div className="flex items-center gap-3 border-t border-gray-200 pt-4 dark:border-gray-800">
                      <button
                        onClick={saveSettings}
                        disabled={settingsSaving}
                        className="flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-sm font-bold text-white transition-all hover:bg-gray-800 active:scale-95 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-gray-100"
                      >
                        {settingsSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        {settingsSaving ? '저장 중...' : '저장 후 반영'}
                      </button>
                      <Link
                        href="/admin/profile"
                        className="flex items-center gap-1 text-xs font-medium text-gray-500 transition-colors hover:text-black dark:text-gray-400 dark:hover:text-white"
                      >
                        프로필에서 상세 설정
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 py-8 text-center">
                    <p className="flex items-center justify-center gap-2 text-sm text-red-600 dark:text-red-400">
                      <AlertCircle className="h-4 w-4" />
                      {settingsMessage?.text || '설정을 불러오지 못했습니다.'}
                    </p>
                    <button
                      onClick={() => loadSettings()}
                      className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      다시 시도
                    </button>
                  </div>
                ))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
