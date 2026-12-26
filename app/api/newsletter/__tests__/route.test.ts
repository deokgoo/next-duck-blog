import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const { mockSendWelcomeEmail } = vi.hoisted(() => ({
  mockSendWelcomeEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/email', () => ({
  sendWelcomeEmail: mockSendWelcomeEmail,
}));

import { POST } from '../route';

function request(email: string) {
  return new NextRequest('https://duckblog.dev/api/newsletter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}

function jsonResponse(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('POST /api/newsletter 웰컴 메일 발송 조건', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    process.env.BUTTONDOWN_API_KEY = 'test-buttondown-key';
    fetchMock.mockReset();
    mockSendWelcomeEmail.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('구독 확정(type=regular)이면 웰컴 메일을 보낸다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 'sub-1', type: 'regular' }));
    const res = await POST(request('user@example.com'));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.pendingConfirmation).toBe(false);
    expect(mockSendWelcomeEmail).toHaveBeenCalledWith('user@example.com');
  });

  it('미확인(type=unactivated)이면 웰컴 메일을 보내지 않고 확인 대기를 알린다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(201, { id: 'sub-1', type: 'unactivated' }));
    const res = await POST(request('someone-else@example.com'));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.pendingConfirmation).toBe(true);
    expect(mockSendWelcomeEmail).not.toHaveBeenCalled();
  });

  it('응답 본문을 읽을 수 없으면 확정으로 간주하지 않는다', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => {
        throw new Error('invalid json');
      },
    } as unknown as Response);
    const res = await POST(request('user@example.com'));
    const data = await res.json();
    expect(data.pendingConfirmation).toBe(true);
    expect(mockSendWelcomeEmail).not.toHaveBeenCalled();
  });
});
