import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---
const mockSet = vi.fn().mockResolvedValue(undefined);
let docs: Array<{ id: string; data: () => Record<string, unknown>; ref: { set: typeof mockSet } }> =
  [];
// slug 조회는 where(...).limit(1).get(), pin 개수 세기는 where('pinned','==',true).get()
// 두 호출 패턴을 모두 지원한다.
const mockWhere = vi.fn((field: string, _op: string, value: unknown) => {
  const result = async () => {
    const found = docs.filter((d) => d.data()[field] === value);
    return { empty: found.length === 0, docs: found };
  };
  return { get: result, limit: () => ({ get: result }) };
});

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

// FieldValue.delete() sentinel을 식별 가능한 값으로 대체한다
vi.mock('firebase-admin/firestore', () => ({
  FieldValue: { delete: () => '__FIELD_DELETE__' },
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

  describe('pinned', () => {
    it('pinned가 boolean이 아니면 400이고 문서를 바꾸지 않는다', async () => {
      docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] })];
      for (const pinned of ['true', 1, 0, null, {}, [true]]) {
        const res = await PATCH(request({ slug: 'hello', pinned }));
        expect(res.status, JSON.stringify(pinned)).toBe(400);
      }
      expect(mockSet).not.toHaveBeenCalled();
    });

    it('pinned만 바꿀 때 다른 필드는 건드리지 않는다', async () => {
      docs = [
        makeDoc('d1', {
          slug: 'hello',
          category: 'dev',
          tags: ['a'],
          layout: 'PostLayout',
          status: 'published',
        }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: true }));
      expect(res.status).toBe(200);
      const updates = mockSet.mock.calls[0][0];
      expect(updates.pinned).toBe(true);
      expect(updates.category).toBeUndefined();
      expect(updates.tags).toBeUndefined();
      expect(updates.layout).toBeUndefined();
      expect(updates.status).toBeUndefined();
      expect(updates.lastmod).toBeTruthy();
    });

    it('pin 시 pinnedAt(등록 시각)을 함께 저장한다', async () => {
      docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] })];
      const res = await PATCH(request({ slug: 'hello', pinned: true }));
      expect(res.status).toBe(200);
      const updates = mockSet.mock.calls[0][0];
      expect(typeof updates.pinnedAt).toBe('string');
      expect(new Date(updates.pinnedAt as string).getTime()).not.toBeNaN();
    });

    it('unpin 시 pinnedAt을 필드 삭제한다', async () => {
      docs = [makeDoc('d1', { slug: 'hello', pinned: true, pinnedAt: '2026-01-01T00:00:00.000Z' })];
      const res = await PATCH(request({ slug: 'hello', pinned: false }));
      expect(res.status).toBe(200);
      const updates = mockSet.mock.calls[0][0];
      expect(updates.pinned).toBe(false);
      expect(updates.pinnedAt).toBe('__FIELD_DELETE__');
    });

    it('pin 상태가 바뀌지 않는 요청은 pinnedAt을 건드리지 않는다', async () => {
      docs = [
        makeDoc('d1', {
          slug: 'hello',
          pinned: true,
          pinnedAt: '2026-01-01T00:00:00.000Z',
          category: 'dev',
          tags: [],
        }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: true, category: 'ai' }));
      expect(res.status).toBe(200);
      const updates = mockSet.mock.calls[0][0];
      expect(updates.pinned).toBeUndefined();
      expect(updates.pinnedAt).toBeUndefined();
      expect(updates.category).toBe('ai');
    });

    it('pin이 이미 3개면 4번째 pin 시도는 400 (이유 포함, 쓰기 없음)', async () => {
      docs = [
        makeDoc('p1', { slug: 'p1', pinned: true }),
        makeDoc('p2', { slug: 'p2', pinned: true }),
        makeDoc('p3', { slug: 'p3', pinned: true }),
        makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: true }));
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toMatch(/3/);
      expect(mockSet).not.toHaveBeenCalled();
    });

    it('pin이 2개면 3번째 pin은 통과한다', async () => {
      docs = [
        makeDoc('p1', { slug: 'p1', pinned: true }),
        makeDoc('p2', { slug: 'p2', pinned: true }),
        makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: true }));
      expect(res.status).toBe(200);
      expect(mockSet.mock.calls[0][0].pinned).toBe(true);
    });

    it('자기 자신이 이미 pin인 글은 다른 글이 3개여도 개수 검사를 통과한다', async () => {
      docs = [
        makeDoc('p1', { slug: 'p1', pinned: true }),
        makeDoc('p2', { slug: 'p2', pinned: true }),
        makeDoc('p3', { slug: 'p3', pinned: true }),
        makeDoc('d1', { slug: 'hello', pinned: true, status: 'published' }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: true, status: 'draft' }));
      expect(res.status).toBe(200);
      expect(mockSet).toHaveBeenCalledTimes(1);
      const updates = mockSet.mock.calls[0][0];
      expect(updates.status).toBe('draft');
      // 이미 같은 pinned 값은 다시 쓰지 않는다 (변경분만 merge)
      expect(updates.pinned).toBeUndefined();
    });

    it('pin 해제(pinned:false)는 개수 제한과 무관하게 통과한다', async () => {
      docs = [
        makeDoc('p1', { slug: 'p1', pinned: true }),
        makeDoc('p2', { slug: 'p2', pinned: true }),
        makeDoc('p3', { slug: 'p3', pinned: true }),
        makeDoc('d1', { slug: 'hello', pinned: true }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: false }));
      expect(res.status).toBe(200);
      expect(mockSet.mock.calls[0][0].pinned).toBe(false);
    });

    it('삭제된 pin 글은 개수 제한에 잡히지 않는다 (레거시 pinned 잔존 방어)', async () => {
      docs = [
        makeDoc('p1', { slug: 'p1', pinned: true, status: 'published' }),
        makeDoc('p2', { slug: 'p2', pinned: true, status: 'published' }),
        // 삭제됐는데 pinned가 남아 있는 문서: admin 목록에 안 나와 풀 수 없으므로 제외
        makeDoc('p3', { slug: 'p3', pinned: true, status: 'deleted' }),
        makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] }),
      ];
      const res = await PATCH(request({ slug: 'hello', pinned: true }));
      expect(res.status).toBe(200);
      expect(mockSet.mock.calls[0][0].pinned).toBe(true);
    });

    it('pin 개수 세기는 where("pinned","==",true) 쿼리를 쓴다 (전체 글 로딩 금지)', async () => {
      docs = [makeDoc('d1', { slug: 'hello', category: 'dev', tags: [] })];
      await PATCH(request({ slug: 'hello', pinned: true }));
      expect(mockWhere).toHaveBeenCalledWith('pinned', '==', true);
    });
  });
});
