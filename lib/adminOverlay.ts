/**
 * Admin overlay 인플레이스 편집의 순수 로직 (파싱/ dirty 판정 / 입력 검증).
 * 컴포넌트와 API 라우트가 공유하며 단위 테스트로 고정한다.
 */

export type PostContext = {
  slug: string;
  category: string;
  locale: 'ko' | 'en' | 'jp';
};

/**
 * Firestore 원본 값. 필드가 없거나 타입이 어긋난 경우 undefined로 구분해
 * "없는 필드를 기본값으로 덮어쓰는" 사고를 막는다.
 */
export type PostMetaOriginal = {
  layout?: string;
  status?: string;
  /** 로드 시점 유효 상태 표시값. status 원본이 없을 때 dirty 판정 기준 */
  effectiveStatus: string;
  category?: string;
  tags?: string[];
  /** pin 상태. 원본이 boolean일 때만 보존, 아니면 undefined */
  pinned?: boolean;
};

/** 오버레이 폼 표시값. 없는 필드는 표시용 폴백을 채우되 dirty 판정에서 제외한다. */
export type PostMetaForm = {
  title: string;
  layout: string;
  status: string;
  category: string;
  tags: string[];
  images?: string | string[];
  pinned: boolean;
};

export const FALLBACK_LAYOUT = 'PostLayout';

/** status 없는 레거시 포스트의 유효 상태 (lib/firestore isPostPublishedAndReady와 동일 규칙) */
export function effectivePostStatus(post: { status?: unknown; draft?: unknown }): string {
  if (typeof post.status === 'string' && post.status) return post.status;
  const isDraft = post.draft === true || String(post.draft) === 'true';
  return isDraft ? 'draft' : 'published';
}

export function buildPostMetaState(post: Record<string, unknown>): {
  original: PostMetaOriginal;
  form: PostMetaForm;
} {
  const original: PostMetaOriginal = {
    layout: typeof post.layout === 'string' && post.layout ? post.layout : undefined,
    status: typeof post.status === 'string' && post.status ? post.status : undefined,
    effectiveStatus: effectivePostStatus(post),
    category: typeof post.category === 'string' && post.category ? post.category : undefined,
    tags: Array.isArray(post.tags)
      ? post.tags.filter((t): t is string => typeof t === 'string')
      : undefined,
    // boolean일 때만 보존 — 없는/타입 어긋난 필드를 기본값으로 덮어쓰지 않는다
    pinned: typeof post.pinned === 'boolean' ? post.pinned : undefined,
  };
  const form: PostMetaForm = {
    title: typeof post.title === 'string' ? post.title : '',
    layout: original.layout ?? FALLBACK_LAYOUT,
    status: effectivePostStatus(post),
    category: original.category ?? '',
    tags: original.tags ? [...original.tags] : [],
    images: post.images as string | string[] | undefined,
    pinned: original.pinned ?? false,
  };
  return { original, form };
}

function sameTags(a: string[] | undefined, b: string[]): boolean {
  if (a === undefined) return b.length === 0;
  return a.length === b.length && a.every((tag, i) => tag === b[i]);
}

/**
 * 사용자가 실제로 바꾼 필드만 골라낸다.
 * 원본에 없던 필드는 표시용 폴백과 같으면 전송하지 않는다.
 */
export type PostMetaDirty = {
  layout?: string;
  status?: string;
  category?: string;
  tags?: string[];
  pinned?: boolean;
};

export function diffPostMeta(original: PostMetaOriginal, form: PostMetaForm): PostMetaDirty {
  const dirty: PostMetaDirty = {};

  const originalLayout = original.layout ?? FALLBACK_LAYOUT;
  if (form.layout !== originalLayout) dirty.layout = form.layout;

  // status 원본이 없으면 form.status는 유효 상태 표시값이다.
  // 셀렉트를 건드리지 않은 경우(표시값 그대로)에는 전송하지 않는다.
  if (form.status !== original.effectiveStatus) {
    dirty.status = form.status;
  }

  const category = form.category.trim();
  if (category !== (original.category ?? '')) dirty.category = category;

  if (!sameTags(original.tags, form.tags)) dirty.tags = [...form.tags];

  // pinned: 원본 유효값(undefined→false)과 다를 때만 전송한다.
  // 건드리지 않은 글을 저장할 때 pinned가 새로 쓰이면 안 된다
  // (status 없는 레거시 글이 draft로 덮였던 사고와 같은 패턴).
  if (form.pinned !== (original.pinned ?? false)) dirty.pinned = form.pinned;

  return dirty;
}

/**
 * 포스트 페이지 경로에서 편집 컨텍스트를 뽑는다.
 * 잘못된 % 인코딩이면 null (비admin 방문자에게도 실행되므로 절대 던지지 않는다).
 * slug는 세그먼트 단위로 decodeURIComponent 해 포스트 페이지의
 * params.slug.join('/') 결합 방식과 맞춘다 (%2F 포함 slug도 조회 가능).
 */
export function parsePostContext(pathname: string): PostContext | null {
  const match = pathname.match(/^\/(?:(en|jp)\/)?blog\/([^/]+)\/(.+?)\/?$/);
  if (!match) return null;
  const [, locale, category, slugPath] = match;
  try {
    const segments = slugPath.split('/');
    if (segments.some((segment) => segment.length === 0)) return null;
    return {
      slug: segments.map((segment) => decodeURIComponent(segment)).join('/'),
      category: decodeURIComponent(category),
      locale: (locale as 'en' | 'jp') || 'ko',
    };
  } catch {
    return null;
  }
}

/** 태그 입력 원문을 저장 시점에 파싱한다 (입력 중 쉼표 타이핑 허용) */
export function parseTagsText(text: string): string[] {
  return text
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export type SiteSettings = {
  blogTitle: string;
  blogDescription: string;
  siteLogo: string;
  favicon: string;
  socialBanner: string;
};

export const SETTINGS_FIELDS = [
  'blogTitle',
  'blogDescription',
  'siteLogo',
  'favicon',
  'socialBanner',
] as const;

/** 사이트 설정 중 실제로 바꾼 필드만 골라낸다 (다른 탭의 변경 덮어쓰기 방지) */
export function diffSettings(original: SiteSettings, current: SiteSettings): Partial<SiteSettings> {
  const dirty: Partial<SiteSettings> = {};
  for (const field of SETTINGS_FIELDS) {
    if (current[field] !== original[field]) dirty[field] = current[field];
  }
  return dirty;
}

export const SETTINGS_LIMITS: Record<(typeof SETTINGS_FIELDS)[number], number> = {
  blogTitle: 200,
  blogDescription: 1000,
  siteLogo: 2048,
  favicon: 2048,
  socialBanner: 2048,
};

const SETTINGS_URL_FIELDS: ReadonlySet<string> = new Set(['siteLogo', 'favicon', 'socialBanner']);

/**
 * 사이트 설정 URL 검증: 빈 문자열(폴백), 루트 상대 경로, http/https 절대 URL만 허용.
 * javascript:/data:/프로토콜 상대(//)와 URL 해석이 불가능한 값은 거부한다.
 * (socialBanner가 OG metadata URL 해석을 거쳐 전 페이지를 깨뜨릴 수 있다)
 */
export function isValidSettingsUrl(value: string): boolean {
  if (value === '') return true;
  if (/[\s\\]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

/** settings 필드 값 검증. 통과하면 null, 실패하면 에러 메시지 */
export function validateSettingsValue(field: string, value: unknown): string | null {
  if (typeof value !== 'string') return `${field} must be a string`;
  const limit = SETTINGS_LIMITS[field as (typeof SETTINGS_FIELDS)[number]];
  if (limit !== undefined && value.length > limit) {
    return `${field} must be at most ${limit} characters`;
  }
  if (SETTINGS_URL_FIELDS.has(field) && !isValidSettingsUrl(value)) {
    return `${field} must be an http(s) URL or a root-relative path`;
  }
  return null;
}
