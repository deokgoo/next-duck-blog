import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---
const mockSet = vi.fn().mockResolvedValue(undefined);
let docs: Array<{ id: string; data: () => Record<string, unknown>; ref: { set: typeof mockSet } }> =
  [];
const mockWhere = vi.fn((_field: string, _op: string, slug: string) => ({
  limit: () => ({
    get: async () => {
      const found = docs.filter((d) => d.data().slug === slug);
      return { empty: found.length === 0, docs: found };
    },
  }),
}));

vi.mock('@/lib/firebaseAdmin', () => ({
  db: { collection: vi.fn(() => ({ where: mockWhere })) },
}));

vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: vi.fn().mockResolvedValue({ ok: true, email: 'admin@example.com' }),
}));

const mockRevalidate = vi.fn();
vi.mock('@/lib/revalidation', () => ({
  revalidateOnPostUpdate: (...args: unknown[]) => mockRevalidate(...args),
}));

import { PATCH } from '../route';

function makeDoc(id: string, data: Record<string, unknown>) {
  return { id, data: () => data, ref: { set: mockSet } };
}

function request(body: unknown): never {
  return new Request('http://localhost/api/admin/post-meta', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as never;
}

beforeEach(() => {
  mockSet.mockClear();
  mockWhere.mockClear();
  mockRevalidate.mockClear();
  docs = [];
});

describe('PATCH /api/admin/post-meta', () => {
  it('B2: 다중 세그먼트 slug(a/b) 글을 slug 필드 조회로 저장한다', async () => {
    docs = [
      makeDoc('legacy-doc', { slug: 'a/b', category: 'dev', tags: ['x'], status: 'published' }),
    ];
    const res = await PATCH(request({ slug: 'a/b', layout: 'PostBanner' }));
    expect(res.status).toBe(200);
    expect(mockSet).toHaveBeenCalledTimes(1);
    const [updates, options] = mockSet.mock.calls[0];
    expect(updates.layout).toBe('PostBanner');
    expect(updates.lastmod).toBeTruthy();
    expect(options).toEqual({ merge: true });
  });

  it('B2: 문서 ID와 slug가 달라도 해당 문서만 갱신한다', async () => {
    docs = [makeDoc('doc-id-123', { slug: 'hello', category: 'dev', tags: [] })];
    const res = await PATCH(request({ slug: 'hello', status: 'draft' }));
    expect(res.status).toBe(200);
    expect(mockSet.mock.calls[0][0].status).toBe('draft');
  });

  it('B2: 경로 조작 slug는 어떤 문서도 건드리지 않고 404', async () => {
    docs = [makeDoc('default', { slug: 'default' })];
    const res = await PATCH(request({ slug: '../authors/default', status: 'draft' }));
    expect(res.status).toBe(404);
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('존재하지 않는 slug는 404', async () => {
    const res = await PATCH(request({ slug: 'nope', status: 'draft' }));
    expect(res.status).toBe(404);
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('실제 변경이 없으면 쓰지 않고 lastmod도 갱신하지 않는다', async () => {
    docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: ['a'], layout: 'PostLayout' })];
    const res = await PATCH(request({ slug: 'hello', layout: 'PostLayout', tags: ['a'] }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.unchanged).toBe(true);
    expect(mockSet).not.toHaveBeenCalled();
    expect(mockRevalidate).not.toHaveBeenCalled();
  });

  it('B6: 카테고리/태그 변경 시 이전 카테고리와 이전 태그를 revalidate에 넘긴다', async () => {
    docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: ['old', 'keep'] })];
    const res = await PATCH(
      request({ slug: 'hello', category: 'ai', tags: ['keep'], status: 'draft' })
    );
    expect(res.status).toBe(200);
    expect(mockRevalidate).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'hello',
        category: 'ai',
        previousCategory: 'dev',
        previousTags: ['old', 'keep'],
        tags: ['keep'],
      })
    );
  });

  it('입력 검증: 타입 혼동/상한 초과/enum 밖은 전부 400이고 문서를 바꾸지 않는다', async () => {
    docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] })];
    const cases: unknown[] = [
      null,
      'not-json{',
      [],
      { slug: 123, layout: 'PostLayout' },
      { slug: 'x'.repeat(513), layout: 'PostLayout' },
      { slug: 'hello', layout: { evil: true } },
      { slug: 'hello', layout: 'Nope' },
      { slug: 'hello', status: ['published'] },
      { slug: 'hello', status: 'bogus' },
      { slug: 'hello', category: '' },
      { slug: 'hello', category: 'a/b' },
      { slug: 'hello', category: 'a b' },
      { slug: 'hello', category: 'x'.repeat(65) },
      { slug: 'hello', category: 42 },
      { slug: 'hello', tags: 'a,b' },
      { slug: 'hello', tags: [1, 2] },
      { slug: 'hello', tags: Array.from({ length: 51 }, (_, i) => `t${i}`) },
      { slug: 'hello', tags: ['x'.repeat(65)] },
      { slug: 'hello' },
      { slug: 'hello', unknownField: 'x' },
    ];
    for (const body of cases) {
      const res = await PATCH(request(body));
      expect(res.status, JSON.stringify(body)?.slice(0, 60)).toBe(400);
    }
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('화이트리스트 밖 필드와 __proto__는 무시된다', async () => {
    docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] })];
    const res = await PATCH(
      request(
        '{"slug":"hello","layout":"PostSimple","__proto__":{"polluted":true},"content":"hacked"}'
      )
    );
    expect(res.status).toBe(200);
    const updates = mockSet.mock.calls[0][0];
    expect(updates.content).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
