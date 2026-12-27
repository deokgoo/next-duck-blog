export type LocaleTranslation = {
  title: string;
  summary: string;
  content?: string;
};

export type PostTranslations = {
  en?: LocaleTranslation;
  jp?: LocaleTranslation;
};

export type Post = {
  slug: string;
  title: string;
  subtitle?: string; // 부제 (h1 아래 한 줄, 선택)
  date: string; // Publish Time (전시 시작 시간)
  createdAt?: string; // Written Date (작성 날짜)
  tags: string[];
  summary: string;
  content: string;
  // 집필 사이클 상태: drafting(draft) → ai-polishing → human-review → approved → published
  status?: 'published' | 'draft' | 'deleted' | 'ai-polishing' | 'human-review' | 'approved'; // Replaces `draft: boolean`
  category?: string; // 'dev' | 'travel' | 'hobby' | 'life'
  layout?: string;
  pinned?: boolean; // 메인 '최근 글' 고정 (최대 3개, 서버에서 강제). 없으면 false로 취급
  pinnedAt?: string; // pin 등록 시각(ISO). pin 그룹 표시 순서(최신 등록이 위). 없으면 그룹 내 후순위
  images?: string | string[];
  authors?: string[];
  lastmod?: string;
  readingTime?: { minutes: number };
  // i18n: locale별 번역 메타데이터 (title, summary)
  translations?: PostTranslations | null;
};

// locale별로 title/summary가 오버라이드된 포스트 뷰
// content는 항상 ko 원문 유지
export type LocalizedPost = Post & {
  _locale: 'ko' | 'en' | 'jp';
  _originalTitle: string; // ko 원본 title
  _originalSummary: string; // ko 원본 summary
};

// Compatibility type for pliny/utils/contentlayer
export type CoreContent<T> = T;

// Compatibility function for pliny/utils/contentlayer
export function coreContent<T>(content: T): CoreContent<T> {
  return content;
}

export function allCoreContent<T>(content: T[]): CoreContent<T>[] {
  return content.map((c) => coreContent(c));
}

// Compatibility for Authors
export type Authors = {
  slug: string;
  name: string;
  avatar?: string;
  occupation?: string;
  company?: string;
  email?: string;
  twitter?: string;
  linkedin?: string;
  github?: string;
  facebook?: string;
  youtube?: string;
  mastodon?: string;
  threads?: string;
  instagram?: string;
  layout?: string;
  body?: { code: string };
  // Blog Metadata
  blogTitle?: string;
  blogDescription?: string;
  siteLogo?: string;
  favicon?: string;
  socialBanner?: string;
  // 포스트/푸터에 표시할 소셜 링크 종류 (예: ['github', 'email'])
  visibleSocials?: string[];
  // 대표 태그 (메인 페이지 필터 버튼으로 표시)
  featuredTags?: string[];
};

export function sortPosts(posts: Post[]): Post[] {
  return posts.sort((a, b) => {
    if (a.date > b.date) return -1;
    if (a.date < b.date) return 1;
    return 0;
  });
}

// Mock authors for now or fetch from Firestore 'authors' collection if implemented later
export const allAuthors: Authors[] = [
  {
    slug: 'default',
    name: 'Template User',
    avatar: '/static/images/avatar.jpg',
    occupation: 'Developer',
    company: 'Company',
    email: 'your.email@example.com',
    twitter: 'https://twitter.com/x',
    linkedin: 'https://www.linkedin.com',
    github: 'https://github.com/username',
    facebook: '',
    youtube: '',
    mastodon: '',
    threads: '',
    instagram: '',
    layout: 'AuthorLayout',
    body: { code: '' },
  },
];

/**
 * Post의 썸네일(첫 번째 이미지) URL을 반환합니다.
 * images가 string이면 그 자체를, string[]이면 첫 번째 요소를 반환합니다.
 * images가 없거나 유효하지 않으면 undefined를 반환합니다.
 */
export function getPostThumbnail(post: Post): string | undefined {
  if (!post.images) return undefined;
  
  if (typeof post.images === 'string') {
    return post.images.trim() || undefined;
  }
  
  if (Array.isArray(post.images)) {
    const firstImage = post.images[0];
    if (firstImage && typeof firstImage === 'string') {
      return firstImage.trim() || undefined;
    }
  }
  
  return undefined;
}
