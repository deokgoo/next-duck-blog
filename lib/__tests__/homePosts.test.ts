import { describe, it, expect } from 'vitest';
import { sortHomePosts } from '@/lib/homePosts';

type TestPost = { slug: string; date: string; pinned?: boolean };

const post = (slug: string, date: string, pinned?: boolean): TestPost => ({
  slug,
  date,
  pinned,
});

describe('sortHomePosts (메인 pin 정렬)', () => {
  it('pin된 글이 먼저, 그 안에서 날짜 내림차순', () => {
    const posts = [
      post('a', '2026-03-01'),
      post('b', '2026-02-01', true),
      post('c', '2026-01-01'),
      post('d', '2026-04-01', true),
    ];
    expect(sortHomePosts(posts).map((p) => p.slug)).toEqual(['d', 'b', 'a', 'c']);
  });

  it('pin이 없으면 날짜 내림차순만 (기존 동작과 동일)', () => {
    const posts = [post('a', '2026-01-01'), post('b', '2026-03-01'), post('c', '2026-02-01')];
    expect(sortHomePosts(posts).map((p) => p.slug)).toEqual(['b', 'c', 'a']);
  });

  it('pinned undefined는 false로 취급한다 (레거시 글)', () => {
    const posts = [post('a', '2026-03-01'), post('b', '2026-01-01', undefined)];
    expect(sortHomePosts(posts).map((p) => p.slug)).toEqual(['a', 'b']);
  });

  it('pinned가 true가 아닌 다른 truthy 값은 pin으로 취급하지 않는다', () => {
    const posts = [
      post('a', '2026-01-01'),
      { slug: 'b', date: '2026-03-01', pinned: 'yes' as unknown as boolean },
    ];
    // 둘 다 pin 아님 → 날짜 내림차순 (b가 먼저)
    expect(sortHomePosts(posts).map((p) => p.slug)).toEqual(['b', 'a']);
  });

  it('입력 배열을 변경하지 않는다', () => {
    const posts = [post('a', '2026-01-01'), post('b', '2026-02-01', true)];
    const copy = [...posts];
    sortHomePosts(posts);
    expect(posts).toEqual(copy);
  });

  it('featured(첫 글)와 목록(slice(1,4)) 분할 시 pin 글이 중복되지 않는다', () => {
    const posts = [
      post('a', '2026-03-01'),
      post('b', '2026-02-01', true),
      post('c', '2026-01-01', true),
      post('d', '2025-12-01'),
      post('e', '2025-11-01'),
    ];
    const sorted = sortHomePosts(posts);
    const featured = sorted[0];
    const list = sorted.slice(1, 4);
    expect(featured.slug).toBe('b'); // 가장 최근 pin 글이 큰 카드
    expect(list.map((p) => p.slug)).toEqual(['c', 'a', 'd']);
    expect(list.every((p) => p.slug !== featured.slug)).toBe(true);
  });
});