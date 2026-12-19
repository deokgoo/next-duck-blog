import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRevalidatePath = vi.fn();
const mockRevalidateTag = vi.fn();
vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
  revalidateTag: (...args: unknown[]) => mockRevalidateTag(...args),
}));

import { revalidateOnPostUpdate } from '@/lib/revalidation';

beforeEach(() => {
  mockRevalidatePath.mockClear();
  mockRevalidateTag.mockClear();
});

describe('revalidateOnPostUpdate (B6)', () => {
  it('카테고리 변경 시 옛 포스트 경로 ko/en/jp를 모두 무효화한다', () => {
    revalidateOnPostUpdate({
      slug: 'hello',
      category: 'ai',
      previousCategory: 'dev',
      tags: ['keep'],
      previousTags: ['old', 'keep'],
    });
    const paths = mockRevalidatePath.mock.calls.map((c) => c[0]);
    expect(paths).toContain('/blog/dev/hello');
    expect(paths).toContain('/en/blog/dev/hello');
    expect(paths).toContain('/jp/blog/dev/hello');
    expect(paths).toContain('/blog/ai/hello');
  });

  it('제거된 태그 페이지도 이전∪새 태그 × 새/옛 카테고리로 무효화한다', () => {
    revalidateOnPostUpdate({
      slug: 'hello',
      category: 'ai',
      previousCategory: 'dev',
      tags: ['keep'],
      previousTags: ['old', 'keep'],
    });
    const paths = mockRevalidatePath.mock.calls.map((c) => c[0]);
    expect(paths).toContain('/dev/tag/old');
    expect(paths).toContain('/ai/tag/old');
    expect(paths).toContain('/dev/tag/keep');
    expect(paths).toContain('/ai/tag/keep');
  });

  it('previousTags가 없는 기존 호출자도 동작한다', () => {
    revalidateOnPostUpdate({ slug: 'hello', category: 'dev', tags: ['a'] });
    const paths = mockRevalidatePath.mock.calls.map((c) => c[0]);
    expect(paths).toContain('/dev/tag/a');
    expect(paths).toContain('/blog/dev/hello');
  });
});
