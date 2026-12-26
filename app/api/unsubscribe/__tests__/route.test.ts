import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
// @ts-expect-error -- .mjs 모듈은 타입 선언이 없다
import { createUnsubscribeToken } from '@/lib/unsubscribe-token.mjs';
import { POST } from '../route';

const API_KEY = 'test-buttondown-key';
const EMAIL = 'user@example.com';

function request(body: unknown) {
  return new NextRequest('https://duckblog.dev/api/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function jsonResponse(status: number, body: unknown = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe('POST /api/unsubscribe', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    process.env.BUTTONDOWN_API_KEY = API_KEY;
    delete process.env.UNSUBSCRIBE_SECRET;
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('토큰 없이 이메일만으로는 해지할 수 없고 Buttondown을 호출하지 않는다', async () => {
    const res = await POST(request({ email: EMAIL }));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('다른 이메일의 토큰으로는 해지할 수 없다', async () => {
    const token = createUnsubscribeToken('attacker@example.com', API_KEY);
    const res = await POST(request({ email: EMAIL, token }));
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('유효한 토큰이면 구독자를 삭제한다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { id: 'sub-1' }))
      .mockResolvedValueOnce(jsonResponse(204));
    const token = createUnsubscribeToken(EMAIL, API_KEY);
    const res = await POST(request({ email: EMAIL, token }));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  });

  it('이미 해지된 주소(조회 404)는 성공으로 취급한다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(404));
    const token = createUnsubscribeToken(EMAIL, API_KEY);
    const res = await POST(request({ email: EMAIL, token }));
    expect(res.status).toBe(200);
  });

  it('Buttondown 조회 실패를 성공으로 위장하지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500));
    const token = createUnsubscribeToken(EMAIL, API_KEY);
    const res = await POST(request({ email: EMAIL, token }));
    expect(res.status).toBe(502);
  });

  it('Buttondown 삭제 실패를 성공으로 위장하지 않는다', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(200, { id: 'sub-1' }))
      .mockResolvedValueOnce(jsonResponse(500));
    const token = createUnsubscribeToken(EMAIL, API_KEY);
    const res = await POST(request({ email: EMAIL, token }));
    expect(res.status).toBe(502);
  });
});
