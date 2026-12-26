import type { Post } from '@/lib/types';

/**
 * pin 그룹 정렬/순서 관리의 단일 진실 공급원.
 * 홈(sortHomePosts)과 admin pin 관리 페이지가 같은 규칙을 쓴다.
 */

/**
 * pin 그룹 내 비교: pinnedAt 내림차순(최근 pin이 위),
 * pinnedAt 없으면 pinnedAt 있는 글 뒤, 같으면 날짜 내림차순.
 */
export function comparePinned<T extends Pick<Post, 'pinnedAt' | 'date'>>(a: T, b: T): number {
  const aAt = typeof a.pinnedAt === 'string' ? a.pinnedAt : '';
  const bAt = typeof b.pinnedAt === 'string' ? b.pinnedAt : '';
  if (aAt !== bAt) return aAt > bAt ? -1 : 1;
  if (a.date > b.date) return -1;
  if (a.date < b.date) return 1;
  return 0;
}

/** pin 그룹 표시 순서로 정렬한 복사본을 반환한다 (입력 불변). */
export function sortPinnedPosts<T extends Pick<Post, 'pinnedAt' | 'date'>>(posts: T[]): T[] {
  return [...posts].sort(comparePinned);
}

/**
 * 원하는 pin 순서(0번이 홈 큰 카드)에 맞춰 타임스탬프를 생성한다.
 * 위부터 1초 간격으로 감소 — 드래그 정렬을 pinnedAt 재계산으로 저장할 때 쓴다.
 */
export function buildPinTimestamps(count: number, baseMs: number = Date.now()): string[] {
  return Array.from({ length: count }, (_, i) =>
    new Date(baseMs - i * 1000).toISOString()
  );
}