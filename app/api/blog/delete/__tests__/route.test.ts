/**
 * 글 삭제 시 pin 해제 테스트.
 *
 * 삭제된 글에 pinned:true가 남으면 pin 개수 제한(최대 3개)에 계속 잡히는데,
 * deleted 글은 admin 목록에 나오지 않아 UI로 풀 경로가 없다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---

let docs: Record<string, Record<string, unknown>> = {};
const updateCalls: Array<{ slug: string; data: Record<string, unknown> }> = [];

const mockDoc = vi.fn((slug: string) => ({
  slug,
  get: vi.fn(async () => ({
    exists: slug in docs,
    data: () => docs[slug],
  })),
  update: vi.fn(async (data: Record<string, unknown>) => {
    updateCalls.push({ slug, data });
  }),
}));

vi.mock('@/lib/firebaseAdmin', () => ({
  db: { collection: vi.fn(() => ({ doc: mockDoc })) },
}));

vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: vi.fn().mockResolvedValue({ ok: true, email: 'admin@example.com' }),
}));

const mockRevalidate = vi.fn();
vi.mock('@/lib/revalidation', () => ({
  revalidateOnPostDelete: (...args: unknown[]) => mockRevalidate(...args),
}));

// vi.mock 호이스팅 때문에 라우트는 동적 import로 불러온다
const loadDELETE = async () => (await import('../route')).DELETE;

function createRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/blog/delete', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  docs = {};
  updateCalls.length = 0;
  mockDoc.mockClear();
  mockRevalidate.mockClear();
});

describe('DELETE /api/blog/delete', () => {
  it('pin된 글을 삭제하면 status:deleted와 함께 pinned:false를 쓴다', async () => {
    docs = {
      hello: { slug: 'hello', category: 'dev', tags: ['a'], status: 'published', pinned: true },
    };

    const DELETE = await loadDELETE();
    const res = await DELETE(createRequest({ slug: 'hello' }) as any);

    expect(res.status).toBe(200);
    expect(updateCalls).toEqual([{ slug: 'hello', data: { status: 'deleted', pinned: false } }]);
    expect(mockRevalidate).toHaveBeenCalledWith({ slug: 'hello', category: 'dev', tags: ['a'] });
  });

  it('pin이 없는 글 삭제도 pinned:false를 명시한다', async () => {
    docs = { hello: { slug: 'hello', category: 'dev', tags: [], status: 'published' } };

    const DELETE = await loadDELETE();
    const res = await DELETE(createRequest({ slug: 'hello' }) as any);

    expect(res.status).toBe(200);
    expect(updateCalls[0].data).toEqual({ status: 'deleted', pinned: false });
  });

  it('존재하지 않는 글은 404이고 쓰지 않는다', async () => {
    const DELETE = await loadDELETE();
    const res = await DELETE(createRequest({ slug: 'nope' }) as any);

    expect(res.status).toBe(404);
    expect(updateCalls).toHaveLength(0);
  });
});
