/**
 * 에디터 저장 시 pin 보존 테스트.
 *
 * save 라우트는 set(postData) 전체 덮어쓰기라, postData에 pinned를 싣지 않으면
 * pin한 글을 에디터에서 저장하는 것만으로 고정이 조용히 사라진다.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---

let docs: Record<string, Record<string, unknown>> = {};
const setCalls: Array<{ slug: string; data: Record<string, unknown> }> = [];
const transactionSetCalls: Array<{ slug: string; data: Record<string, unknown> }> = [];
const transactionDeleteCalls: string[] = [];

const mockDoc = vi.fn((slug: string) => ({
  slug,
  get: vi.fn(async () => ({
    exists: slug in docs,
    data: () => docs[slug],
  })),
  set: vi.fn(async (data: Record<string, unknown>) => {
    setCalls.push({ slug, data });
  }),
  delete: vi.fn(async () => {}),
}));

const mockRunTransaction = vi.fn(async (fn: (t: any) => Promise<void>) => {
  const transaction = {
    set: vi.fn((ref: { slug: string }, data: Record<string, unknown>) => {
      transactionSetCalls.push({ slug: ref.slug, data });
    }),
    delete: vi.fn((ref: { slug: string }) => {
      transactionDeleteCalls.push(ref.slug);
    }),
  };
  await fn(transaction);
  return transaction;
});

vi.mock('@/lib/firebaseAdmin', () => ({
  db: {
    collection: vi.fn(() => ({ doc: mockDoc })),
    runTransaction: mockRunTransaction,
  },
}));

vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: vi.fn().mockResolvedValue({ ok: true, email: 'admin@example.com' }),
}));

vi.mock('@/lib/revalidation', () => ({
  revalidateOnPostCreate: vi.fn(),
  revalidateOnPostUpdate: vi.fn(),
}));

vi.mock('@/lib/indexnow', () => ({
  submitUrlToIndexNow: vi.fn().mockResolvedValue(undefined),
}));

// vi.mock 호이스팅 때문에 라우트는 동적 import로 불러온다 (기존 save 테스트 패턴)
const loadPOST = async () => (await import('../route')).POST;

function createRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/blog/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-token' },
    body: JSON.stringify(body),
  });
}

function saveBody(overrides: Record<string, unknown> = {}) {
  return {
    content: '# 본문',
    metadata: {
      title: 'Hello',
      slug: 'hello',
      date: '2026-12-21',
      tags: ['test'],
      summary: '요약',
      draft: false,
    },
    previousSlug: 'hello',
    ...overrides,
  };
}

beforeEach(() => {
  docs = {};
  setCalls.length = 0;
  transactionSetCalls.length = 0;
  transactionDeleteCalls.length = 0;
  mockDoc.mockClear();
  mockRunTransaction.mockClear();
});

describe('POST /api/blog/save pin 보존', () => {
  it('pin된 글을 같은 slug로 저장하면 pinned:true가 유지된다', async () => {
    docs = { hello: { slug: 'hello', status: 'published', pinned: true } };

    const POST = await loadPOST();
    const res = await POST(createRequest(saveBody()) as any);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(setCalls).toHaveLength(1);
    expect(setCalls[0].slug).toBe('hello');
    expect(setCalls[0].data.pinned).toBe(true);
  });

  it('slug를 바꿔 저장해도 이전 문서의 pin이 새 문서로 이어진다', async () => {
    docs = { 'old-hello': { slug: 'old-hello', status: 'published', pinned: true } };

    const body = saveBody({ previousSlug: 'old-hello' });
    const POST = await loadPOST();
    const res = await POST(createRequest(body) as any);
    const data = await res.json();

    expect(data.success).toBe(true);
    expect(transactionDeleteCalls).toEqual(['old-hello']);
    expect(transactionSetCalls).toHaveLength(1);
    expect(transactionSetCalls[0].slug).toBe('hello');
    expect(transactionSetCalls[0].data.pinned).toBe(true);
  });

  it('pin이 없는 글은 pinned:false를 명시적으로 싣는다 (키 생략 금지)', async () => {
    docs = { hello: { slug: 'hello', status: 'published' } };

    const POST = await loadPOST();
    const res = await POST(createRequest(saveBody()) as any);

    expect((await res.json()).success).toBe(true);
    expect(setCalls[0].data).toHaveProperty('pinned', false);
  });

  it('기존 pinned가 boolean true가 아니면 false로 정규화한다', async () => {
    docs = { hello: { slug: 'hello', status: 'published', pinned: 'true' } };

    const POST = await loadPOST();
    const res = await POST(createRequest(saveBody()) as any);

    expect((await res.json()).success).toBe(true);
    expect(setCalls[0].data.pinned).toBe(false);
  });

  it('새 글(previousSlug 없음)은 pinned:false로 생성된다', async () => {
    const body = saveBody();
    delete (body as Record<string, unknown>).previousSlug;

    const POST = await loadPOST();
    const res = await POST(createRequest(body) as any);

    expect((await res.json()).success).toBe(true);
    expect(setCalls[0].data.pinned).toBe(false);
  });
});
