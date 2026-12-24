import { describe, it, expect } from 'vitest';
import { splitHomeSections } from '@/lib/homeSections';
import { sortHomePosts } from '@/lib/homePosts';

type TestPost = { slug: string; date: string; pinned?: boolean };

const post = (slug: string, date: string, pinned?: boolean): TestPost => ({
  slug,
  date,
  pinned,
});

describe('splitHomeSections (작가 추천 / 최신 글 분할)', () => {
  it('pin 글은 추천으로, 나머지는 최신 글로 가고 중복이 없다', () => {
    const posts = [
      post('a', '2026-03-01'),
      post('b', '2026-02-01', true),
      post('c', '2026-01-01', true),
      post('d', '2025-12-01'),
      post('e', '2025-11-01'),
    ];
    const { recommended, latest } = splitHomeSections(sortHomePosts(posts));
    expect(recommended.map((p) => p.slug)).toEqual(['b', 'c']);
    expect(latest.map((p) => p.slug)).toEqual(['a', 'd', 'e']);
    const all = [...recommended, ...latest].map((p) => p.slug);
    expect(new Set(all).size).toBe(all.length);
  });

  it('최신 글은 기본 4개까지만 보여준다', () => {
    const posts = [
      post('pin', '2026-06-01', true),
      post('a', '2026-05-01'),
      post('b', '2026-04-01'),
      post('c', '2026-03-01'),
      post('d', '2026-02-01'),
      post('e', '2026-01-01'),
    ];
    const { recommended, latest } = splitHomeSections(sortHomePosts(posts));
    expect(recommended.map((p) => p.slug)).toEqual(['pin']);
    expect(latest.map((p) => p.slug)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('pin이 없으면 추천은 비고 최신 글만 날짜순으로 나온다', () => {
    const posts = [post('a', '2026-01-01'), post('b', '2026-03-01'), post('c', '2026-02-01')];
    const { recommended, latest } = splitHomeSections(sortHomePosts(posts));
    expect(recommended).toEqual([]);
    expect(latest.map((p) => p.slug)).toEqual(['b', 'c', 'a']);
  });

  it('전부 pin이면 최신 글은 비어 있다', () => {
    const posts = [post('a', '2026-01-01', true), post('b', '2026-02-01', true)];
    const { recommended, latest } = splitHomeSections(sortHomePosts(posts));
    expect(recommended.map((p) => p.slug)).toEqual(['b', 'a']);
    expect(latest).toEqual([]);
  });

  it('pin 상한(3개)을 넘는 데이터가 있어도 추천에서 글이 사라지지 않는다', () => {
    const posts = [
      post('a', '2026-04-01', true),
      post('b', '2026-03-01', true),
      post('c', '2026-02-01', true),
      post('d', '2026-01-01', true),
      post('e', '2025-12-01'),
    ];
    const { recommended, latest } = splitHomeSections(sortHomePosts(posts));
    expect(recommended.map((p) => p.slug)).toEqual(['a', 'b', 'c', 'd']);
    expect(latest.map((p) => p.slug)).toEqual(['e']);
  });

  it('pinned undefined / truthy 비불리언은 추천에 들어가지 않는다', () => {
    const posts: TestPost[] = [
      post('a', '2026-03-01', undefined),
      { slug: 'b', date: '2026-02-01', pinned: 'yes' as unknown as boolean },
    ];
    const { recommended, latest } = splitHomeSections(sortHomePosts(posts));
    expect(recommended).toEqual([]);
    expect(latest.map((p) => p.slug)).toEqual(['a', 'b']);
  });

  it('입력 배열을 변경하지 않는다', () => {
    const posts = [post('a', '2026-01-01'), post('b', '2026-02-01', true)];
    const copy = [...posts];
    splitHomeSections(posts);
    expect(posts).toEqual(copy);
  });
});
