import type { Post } from '@/lib/types';

/**
 * 메인 '작가 추천' / '최신 글' 섹션 분할.
 *
 * 입력은 sortHomePosts로 정렬이 끝난 목록을 전제한다
 * (pin 그룹 먼저, 그 안에서 정렬 기준 내림차순 / 일반 글 날짜 내림차순).
 * filter는 순서를 보존하므로, pin 그룹의 정렬 기준이 바뀌어도
 * (예: pinnedAt 기반 순서) 이 분할 로직은 그대로 따라간다.
 *
 * - recommended: pin된 글 전부 (서버에서 최대 3개로 강제되지만,
 *   상한을 넘는 레거시 데이터가 있어도 글이 메인에서 사라지지 않게 전부 보여준다)
 * - latest: pin되지 않은 글 중 최신 latestCount개.
 *   추천과 겹치는 글은 구조적으로 없다 (pinned 여부로 양분).
 *
 * pinned 필드가 없는 레거시 글은 추천에 들어가지 않는다 (undefined !== true).
 * 입력 배열을 변경하지 않는다.
 */
export function splitHomeSections<T extends Pick<Post, 'pinned'>>(
  sortedPosts: T[],
  latestCount = 4
): { recommended: T[]; latest: T[] } {
  const recommended = sortedPosts.filter((p) => p.pinned === true);
  const latest = sortedPosts.filter((p) => p.pinned !== true).slice(0, latestCount);
  return { recommended, latest };
}
