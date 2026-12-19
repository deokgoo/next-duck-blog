import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockVerifyIdToken = vi.fn();
vi.mock('@/lib/firebaseAdmin', () => ({
  adminAuth: { verifyIdToken: (...args: unknown[]) => mockVerifyIdToken(...args) },
}));

import { requireAdmin } from '@/lib/auth/serverAuth';

function request(token?: string): never {
  return new Request('http://localhost/api/admin/posts', {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }) as never;
}

const originalEnv = process.env.NEXT_PUBLIC_ADMIN_EMAILS;

beforeEach(() => {
  mockVerifyIdToken.mockReset();
  process.env.NEXT_PUBLIC_ADMIN_EMAILS = 'admin@example.com, second@example.com';
});

afterEach(() => {
  process.env.NEXT_PUBLIC_ADMIN_EMAILS = originalEnv;
});

describe('requireAdmin', () => {
  it('무토큰은 401', async () => {
    const result = await requireAdmin(request());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(401);
  });

  it('잘못된 토큰은 401', async () => {
    mockVerifyIdToken.mockRejectedValue(new Error('bad token'));
    const result = await requireAdmin(request('bogus'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(401);
  });

  it('유효하지만 비admin 토큰은 403', async () => {
    mockVerifyIdToken.mockResolvedValue({ email: 'someone@example.com' });
    const result = await requireAdmin(request('valid'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(403);
  });

  it('admin 토큰은 통과한다', async () => {
    mockVerifyIdToken.mockResolvedValue({ email: 'second@example.com' });
    const result = await requireAdmin(request('valid'));
    expect(result).toEqual({ ok: true, email: 'second@example.com' });
  });

  it('admin 이메일 env가 비면 전원 403 (fail-closed)', async () => {
    process.env.NEXT_PUBLIC_ADMIN_EMAILS = '';
    mockVerifyIdToken.mockResolvedValue({ email: 'admin@example.com' });
    const result = await requireAdmin(request('valid'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(403);
  });
});
