import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequireAdmin = vi.fn();
vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));

const mockSerialize = vi.fn().mockResolvedValue({ compiledSource: 'x' });
vi.mock('next-mdx-remote/serialize', () => ({
  serialize: (...args: unknown[]) => mockSerialize(...args),
}));

import { POST } from '../route';

function request(body: unknown): never {
  return new Request('http://localhost/api/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as never;
}

beforeEach(() => {
  mockRequireAdmin.mockReset();
  mockSerialize.mockClear();
});

describe('POST /api/preview', () => {
  it('무토큰(401)이면 그대로 반환하고 serialize하지 않는다', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: false,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    const res = await POST(request({ content: '# hi' }));
    expect(res.status).toBe(401);
    expect(mockSerialize).not.toHaveBeenCalled();
  });

  it('비admin(403)이면 그대로 반환하고 serialize하지 않는다', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: false,
      response: Response.json({ error: 'Forbidden' }, { status: 403 }),
    });
    const res = await POST(request({ content: '# hi' }));
    expect(res.status).toBe(403);
    expect(mockSerialize).not.toHaveBeenCalled();
  });

  it('admin 통과 시 serialize 결과를 반환한다', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    const res = await POST(request({ content: '# hi' }));
    expect(res.status).toBe(200);
    expect(mockSerialize).toHaveBeenCalledWith('# hi', expect.anything());
    expect(await res.json()).toEqual({ mdxSource: { compiledSource: 'x' } });
  });

  it('admin이어도 content가 없거나 문자열이 아니면 400', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    expect((await POST(request({}))).status).toBe(400);
    expect((await POST(request({ content: 123 }))).status).toBe(400);
    expect(mockSerialize).not.toHaveBeenCalled();
  });

  it('admin이어도 상한 초과 content는 400이고 serialize하지 않는다', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    const res = await POST(request({ content: 'a'.repeat(500_001) }));
    expect(res.status).toBe(400);
    expect(mockSerialize).not.toHaveBeenCalled();
  });
});
