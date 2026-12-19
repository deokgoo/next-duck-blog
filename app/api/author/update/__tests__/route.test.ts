import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUpdateAuthor = vi.fn().mockResolvedValue(undefined);
const mockRequireAdmin = vi.fn();

vi.mock('@/lib/firestore', () => ({
  updateAuthor: (...args: unknown[]) => mockUpdateAuthor(...args),
}));

vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));

vi.mock('@/lib/revalidation', () => ({
  revalidateOnAuthorUpdate: vi.fn(),
}));

import { POST } from '../route';

function request(body: unknown): never {
  return new Request('http://localhost/api/author/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as never;
}

beforeEach(() => {
  mockUpdateAuthor.mockClear();
  mockRequireAdmin.mockReset();
  mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
});

describe('POST /api/author/update', () => {
  it('무인증이면 requireAdmin 응답을 그대로 반환하고 쓰지 않는다', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: false,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    const res = await POST(request({ slug: 'default', data: { blogTitle: 'hacked' } }));
    expect(res.status).toBe(401);
    expect(mockUpdateAuthor).not.toHaveBeenCalled();
  });

  it('화이트리스트 밖 필드는 버리고 허용 필드만 저장한다', async () => {
    const res = await POST(
      request({
        slug: 'default',
        data: {
          slug: 'default',
          name: '덕구',
          blogTitle: '새 제목',
          isAdmin: true,
          role: 'superuser',
          __proto__: { polluted: true },
        },
      })
    );
    expect(res.status).toBe(200);
    expect(mockUpdateAuthor).toHaveBeenCalledWith('default', {
      slug: 'default',
      name: '덕구',
      blogTitle: '새 제목',
    });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('잘못된 slug/타입/URL/상한 초과는 400', async () => {
    const cases: unknown[] = [
      { slug: '../posts/hello', data: { name: 'x' } },
      { slug: 'a/b', data: { name: 'x' } },
      { slug: '', data: { name: 'x' } },
      { slug: 42, data: { name: 'x' } },
      { slug: 'default', data: null },
      { slug: 'default', data: { name: 42 } },
      { slug: 'default', data: { blogTitle: 'x'.repeat(201) } },
      { slug: 'default', data: { socialBanner: 'javascript:alert(1)' } },
      { slug: 'default', data: { siteLogo: 'http://[invalid' } },
      { slug: 'default', data: { featuredTags: 'a,b' } },
      { slug: 'default', data: { featuredTags: [1] } },
      { slug: 'default', data: {} },
      null,
      'not-json{',
    ];
    for (const body of cases) {
      const res = await POST(request(body));
      expect(res.status, JSON.stringify(body)?.slice(0, 60)).toBe(400);
    }
    expect(mockUpdateAuthor).not.toHaveBeenCalled();
  });

  it('프로필 폼의 정상 payload(문자열 배열 포함)는 저장된다', async () => {
    const res = await POST(
      request({
        slug: 'default',
        data: {
          name: '덕구',
          avatar: '/static/images/avatar.jpg',
          github: 'https://github.com/deokgoo',
          visibleSocials: ['github', 'email'],
          featuredTags: ['dev'],
        },
      })
    );
    expect(res.status).toBe(200);
    expect(mockUpdateAuthor).toHaveBeenCalledTimes(1);
  });
});
