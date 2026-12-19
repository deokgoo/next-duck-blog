import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUpdateAuthor = vi.fn().mockResolvedValue(undefined);
const mockGetAuthor = vi.fn();

vi.mock('@/lib/firestore', () => ({
  getAuthorBySlug: (...args: unknown[]) => mockGetAuthor(...args),
  updateAuthor: (...args: unknown[]) => mockUpdateAuthor(...args),
}));

vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: vi.fn().mockResolvedValue({ ok: true, email: 'admin@example.com' }),
}));

vi.mock('@/lib/revalidation', () => ({
  revalidateOnAuthorUpdate: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

import { GET, PATCH } from '../route';

function request(body: unknown): never {
  return new Request('http://localhost/api/admin/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as never;
}

beforeEach(() => {
  mockUpdateAuthor.mockClear();
  mockGetAuthor.mockReset();
});

describe('PATCH /api/admin/settings (B5)', () => {
  it('위험/해석 불가 URL은 400이고 문서를 바꾸지 않는다', async () => {
    const cases: unknown[] = [
      { socialBanner: 'javascript:alert(1)' },
      { siteLogo: 'data:text/html;base64,PHNjcmlwdD4=' },
      { favicon: '//evil.example/x.ico' },
      { socialBanner: 'http://[invalid' },
      { siteLogo: 'ftp://example.com/logo.png' },
      { siteLogo: '/static/my logo.png' },
      { socialBanner: 'x'.repeat(100_000) },
      { blogTitle: 'x'.repeat(201) },
      { blogDescription: 'x'.repeat(1001) },
      { blogTitle: 42 },
      { siteLogo: { url: 'https://example.com' } },
      null,
      'not-json{',
      [],
      {},
      { unknownField: 'x' },
    ];
    for (const body of cases) {
      const res = await PATCH(request(body));
      expect(res.status, JSON.stringify(body)?.slice(0, 60)).toBe(400);
    }
    expect(mockUpdateAuthor).not.toHaveBeenCalled();
  });

  it('정상 https URL, 루트 상대 경로, 빈 문자열(폴백)은 저장된다', async () => {
    const res = await PATCH(
      request({
        blogTitle: '새 제목',
        siteLogo: 'https://example.com/logo.png',
        favicon: '/static/favicon.ico',
        socialBanner: '',
      })
    );
    expect(res.status).toBe(200);
    expect(mockUpdateAuthor).toHaveBeenCalledWith('default', {
      blogTitle: '새 제목',
      siteLogo: 'https://example.com/logo.png',
      favicon: '/static/favicon.ico',
      socialBanner: '',
    });
  });
});

describe('GET /api/admin/settings', () => {
  it('문자열이 아닌 저장값은 빈 문자열로 정규화한다', async () => {
    mockGetAuthor.mockResolvedValue({
      blogTitle: '제목',
      blogDescription: 123,
      siteLogo: null,
      favicon: undefined,
      socialBanner: { bad: true },
    });
    const res = await GET(request({}));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.settings).toEqual({
      blogTitle: '제목',
      blogDescription: '',
      siteLogo: '',
      favicon: '',
      socialBanner: '',
    });
  });
});
