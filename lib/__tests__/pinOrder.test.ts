import { describe, it, expect } from 'vitest';
import { comparePinned, sortPinnedPosts, buildPinTimestamps } from '@/lib/pinOrder';

type TestPost = { slug: string; date: string; pinnedAt?: string };

const post = (slug: string, date: string, pinnedAt?: string): TestPost => ({
  slug,
  date,
  pinnedAt,
});

describe('comparePinned / sortPinnedPosts (pin 그룹 순서)', () => {
  it('pinnedAt 내림차순: 최근 pin이 위', () => {
    const posts = [
      post('a', '2026-01-01', '2026-06-01T00:00:00.000Z'),
      post('b', '2026-03-01', '2026-06-03T00:00:00.000Z'),
      post('c', '2026-02-01', '2026-06-02T00:00:00.000Z'),
    ];
    expect(sortPinnedPosts(posts).map((p) => p.slug)).toEqual(['b', 'c', 'a']);
  });

  it('pinnedAt이 없는 글은 있는 글 뒤로 (레거시 pin 호환)', () => {
    const posts = [post('legacy', '2026-05-01'), post('new', '2026-01-01', '2026-06-01T00:00:00.000Z')];
    expect(sortPinnedPosts(posts).map((p) => p.slug)).toEqual(['new', 'legacy']);
  });

  it('pinnedAt이 모두 없으면 날짜 내림차순 (기존 동작과 동일)', () => {
    const posts = [post('a', '2026-01-01'), post('b', '2026-03-01'), post('c', '2026-02-01')];
    expect(sortPinnedPosts(posts).map((p) => p.slug)).toEqual(['b', 'c', 'a']);
  });

  it('pinnedAt이 같으면 날짜 내림차순', () => {
    const ts = '2026-06-01T00:00:00.000Z';
    const posts = [post('a', '2026-01-01', ts), post('b', '2026-03-01', ts)];
    expect(sortPinnedPosts(posts).map((p) => p.slug)).toEqual(['b', 'a']);
  });

  it('입력 배열을 변경하지 않는다', () => {
    const posts = [post('a', '2026-01-01'), post('b', '2026-02-01')];
    const copy = [...posts];
    sortPinnedPosts(posts);
    expect(posts).toEqual(copy);
  });
});

describe('buildPinTimestamps (드래그 정렬 저장용 타임스탬프)', () => {
  it('위부터 1초 간격으로 감소한다', () => {
    const base = new Date('2026-06-01T00:00:00.000Z').getTime();
    const stamps = buildPinTimestamps(3, base);
    expect(stamps).toHaveLength(3);
    expect(stamps[0]).toBe('2026-06-01T00:00:00.000Z');
    expect(new Date(stamps[1]).getTime()).toBe(base - 1000);
    expect(new Date(stamps[2]).getTime()).toBe(base - 2000);
  });

  it('생성된 타임스탬프 순서가 comparePinned 정렬 결과와 일치한다', () => {
    const stamps = buildPinTimestamps(3);
    const posts = stamps.map((pinnedAt, i) => post(`p${i}`, '2026-01-01', pinnedAt));
    // buildPinTimestamps는 내림차순이므로 정렬 후에도 같은 순서여야 한다
    expect(sortPinnedPosts(posts).map((p) => p.slug)).toEqual(['p0', 'p1', 'p2']);
  });

  it('comparePinned은 부등호만 반환한다', () => {
    const a = post('a', '2026-01-01', '2026-06-02T00:00:00.000Z');
    const b = post('b', '2026-01-01', '2026-06-01T00:00:00.000Z');
    expect(comparePinned(a, b)).toBeLessThan(0);
    expect(comparePinned(b, a)).toBeGreaterThan(0);
    expect(comparePinned(a, a)).toBe(0);
  });
});