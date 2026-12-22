import type { Post } from '@/lib/types';
import { comparePinned } from '@/lib/pinOrder';

/**
 * 메인 '최근 글' 전용 정렬.
 * pin된 글이 먼저, 그 안에서 pinnedAt 내림차순(최근 pin이 위).
 * pinnedAt이 같거나 없으면 날짜 내림차순. 그다음 일반 글 날짜 내림차순.
 *
 * lib/types의 sortPosts(전역 날짜순)는 피드/사이트맵/카테고리가 날짜순을
 * 전제하므로 건드리지 않는다. pin 정렬은 메인에서만 쓰는 분리 로직이다.
 *
 * pinned 필드가 없는 레거시 글은 false로 취급한다 (undefined !== true).
 * 입력 배열을 변경하지 않고 복사본을 정렬해 반환한다.
 */
export function sortHomePosts<T extends Pick<Post, 'pinned' | 'pinnedAt' | 'date'>>(posts: T[]): T[] {
  return [...posts].sort((a, b) => {
    const aRank = a.pinned === true ? 0 : 1;
    const bRank = b.pinned === true ? 0 : 1;
    if (aRank !== bRank) return aRank - bRank;
    return comparePinned(a, b);
  });
}