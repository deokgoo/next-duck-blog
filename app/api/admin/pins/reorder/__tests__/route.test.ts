import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---
const mockUpdate = vi.fn();
const mockBatchCommit = vi.fn().mockResolvedValue(undefined);
let docs: Array<{ id: string; data: () => Record<string, unknown>; ref: { update: typeof mockUpdate } }> =
  [];

const mockWhere = vi.fn((field: string, _op: string, value: unknown) => {
  const result = async () => {
    const found = docs.filter((d) => d.data()[field] === value);
    return { empty: found.length === 0, docs: found };
  };
  return { get: result, limit: () => ({ get: result }) };
});

vi.mock('@/lib/firebaseAdmin', () => ({
  db: {
    collection: vi.fn(() => ({ where: mockWhere })),
    batch: vi.fn(() => ({ update: mockUpdate, commit: mockBatchCommit })),
  },
}));

vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: vi.fn().mockResolvedValue({ ok: true, email: 'admin@example.com' }),
}));

const mockRevalidateHome = vi.fn();
vi.mock('@/lib/revalidation', () => ({
  revalidateHomeRoutes: (...args: unknown[]) => mockRevalidateHome(...args),
}));

import { POST } from '../route';

function makeDoc(id: string, data: Record<string, unknown>) {
  return { id, data: () => data, ref: { update: mockUpdate } };
}

function request(body: unknown): never {
  return new Request('http://localhost/api/admin/pins/reorder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as never;
}

beforeEach(() => {
  mockUpdate.mockClear();
  mockBatchCommit.mockClear();
  mockWhere.mockClear();
  mockRevalidateHome.mockClear();
  docs = [];
});

describe('POST /api/admin/pins/reorder', () => {
  it('순서대로 pinnedAt을 1초 간격 감소 타임스탬프로 재계산해 저장한다', async () => {
    docs = [
      makeDoc('d1', { slug: 'a', pinned: true, status: 'published' }),
      makeDoc('d2', { slug: 'b', pinned: true, status: 'published' }),
      makeDoc('d3', { slug: 'c', pinned: true, status: 'published' }),
    ];
    const res = await POST(request({ slugs: ['c', 'a', 'b'] }));
    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledTimes(3);
    const stamps = mockUpdate.mock.calls.map(
      ([, updates]) => new Date((updates as { pinnedAt: string }).pinnedAt).getTime()
    );
    // 요청 순서(c,a,b)가 위 = 타임스탬프 감소
    expect(stamps[0]).toBeGreaterThan(stamps[1]);
    expect(stamps[1]).toBeGreaterThan(stamps[2]);
    expect(stamps[0] - stamps[1]).toBe(1000);
    expect(mockBatchCommit).toHaveBeenCalledTimes(1);
    expect(mockRevalidateHome).toHaveBeenCalled();
  });

  it('pin 상태가 아닌 글이 섞이면 400이고 아무것도 쓰지 않는다', async () => {
    docs = [
      makeDoc('d1', { slug: 'a', pinned: true, status: 'published' }),
      makeDoc('d2', { slug: 'b', status: 'published' }),
    ];
    const res = await POST(request({ slugs: ['a', 'b'] }));
    expect(res.status).toBe(400);
    expect(mockBatchCommit).not.toHaveBeenCalled();
  });

  it('삭제된 글은 순서 대상이 아니다', async () => {
    docs = [
      makeDoc('d1', { slug: 'a', pinned: true, status: 'published' }),
      makeDoc('d2', { slug: 'b', pinned: true, status: 'deleted' }),
    ];
    const res = await POST(request({ slugs: ['a', 'b'] }));
    expect(res.status).toBe(400);
    expect(mockBatchCommit).not.toHaveBeenCalled();
  });

  it('존재하지 않는 slug는 404', async () => {
    docs = [makeDoc('d1', { slug: 'a', pinned: true, status: 'published' })];
    const res = await POST(request({ slugs: ['a', 'nope'] }));
    expect(res.status).toBe(404);
    expect(mockBatchCommit).not.toHaveBeenCalled();
  });

  it('입력 검증: 빈 배열/4개 초과/비문자열은 400', async () => {
    docs = [makeDoc('d1', { slug: 'a', pinned: true, status: 'published' })];
    const cases: unknown[] = [
      null,
      'not-json{',
      [],
      { slugs: [] },
      { slugs: ['a', 'b', 'c', 'd'] },
      { slugs: [''] },
      { slugs: [123] },
      { slugs: 'a' },
      { slugs: ['x'.repeat(513)] },
    ];
    for (const body of cases) {
      const res = await POST(request(body));
      expect(res.status, JSON.stringify(body)?.slice(0, 40)).toBe(400);
    }
    expect(mockBatchCommit).not.toHaveBeenCalled();
  });
});