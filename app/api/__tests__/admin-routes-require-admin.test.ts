import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequireAdmin = vi.fn();
vi.mock('@/lib/auth/serverAuth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));

// db/storage는 인증 실패 시 절대 호출되면 안 되고, 통과 시에는 최소 동작만 흉내낸다.
const mockCollection = vi.fn();
vi.mock('@/lib/firebaseAdmin', () => ({
  db: { collection: (...args: unknown[]) => mockCollection(...args) },
  storage: { bucket: () => { throw new Error('storage should not be reached'); } },
}));
vi.mock('@/lib/db/templates', () => ({}));

import { GET as versionsGET } from '../admin/versions/route';
import {
  GET as ideasGET,
  POST as ideasPOST,
  PATCH as ideasPATCH,
  DELETE as ideasDELETE,
} from '../blog-ideas/route';
import { GET as debugGET } from '../debug/firestore/route';
import { POST as uploadPOST } from '../images/upload/route';
import {
  GET as templatesGET,
  POST as templatesPOST,
  DELETE as templatesDELETE,
  PUT as templatesPUT,
} from '../templates/route';

function req(url: string, init: RequestInit = {}): never {
  return new Request(url, init) as never;
}
const json = (method: string, body: unknown = {}) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const handlers: Array<[string, () => Promise<Response>]> = [
  ['admin/versions GET', () => versionsGET(req('http://localhost/api/admin/versions?slug=x'))],
  ['blog-ideas GET', () => ideasGET(req('http://localhost/api/blog-ideas'))],
  ['blog-ideas POST', () => ideasPOST(req('http://localhost/api/blog-ideas', json('POST')))],
  ['blog-ideas PATCH', () => ideasPATCH(req('http://localhost/api/blog-ideas', json('PATCH')))],
  ['blog-ideas DELETE', () => ideasDELETE(req('http://localhost/api/blog-ideas', json('DELETE')))],
  ['debug/firestore GET', () => debugGET(req('http://localhost/api/debug/firestore'))],
  ['images/upload POST', () => uploadPOST(req('http://localhost/api/images/upload', { method: 'POST', body: new FormData() }))],
  ['templates GET', () => templatesGET(req('http://localhost/api/templates'))],
  ['templates POST', () => templatesPOST(req('http://localhost/api/templates', json('POST')))],
  ['templates DELETE', () => templatesDELETE(req('http://localhost/api/templates?id=1', { method: 'DELETE' }))],
  ['templates PUT', () => templatesPUT(req('http://localhost/api/templates', json('PUT')))],
];

beforeEach(() => {
  mockRequireAdmin.mockReset();
  mockCollection.mockReset();
});

describe('남은 admin 라우트 requireAdmin 교체', () => {
  it.each(handlers)('%s: 무토큰(401)이면 그대로 반환하고 db를 건드리지 않는다', async (_name, call) => {
    mockRequireAdmin.mockResolvedValue({
      ok: false,
      response: Response.json({ error: 'Unauthorized' }, { status: 401 }),
    });
    const res = await call();
    expect(res.status).toBe(401);
    expect(mockCollection).not.toHaveBeenCalled();
  });

  it.each(handlers)('%s: 비admin(403)이면 그대로 반환하고 db를 건드리지 않는다', async (_name, call) => {
    mockRequireAdmin.mockResolvedValue({
      ok: false,
      response: Response.json({ error: 'Forbidden' }, { status: 403 }),
    });
    const res = await call();
    expect(res.status).toBe(403);
    expect(mockCollection).not.toHaveBeenCalled();
  });

  it('admin 통과 시 versions는 slug 없으면 400 (인증 이후 로직 도달)', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    const res = await versionsGET(req('http://localhost/api/admin/versions'));
    expect(res.status).toBe(400);
  });

  it('admin 통과 시 blog-ideas GET은 목록을 반환한다', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    mockCollection.mockReturnValue({
      orderBy: () => ({ get: async () => ({ docs: [] }) }),
    });
    const res = await ideasGET(req('http://localhost/api/blog-ideas'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ideas: [] });
  });

  it('admin 통과 시 templates GET은 목록을 반환한다', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    mockCollection.mockReturnValue({
      orderBy: () => ({ get: async () => ({ docs: [] }) }),
    });
    const res = await templatesGET(req('http://localhost/api/templates'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  it('admin 통과 시 images/upload는 파일 없으면 400 (인증 이후 로직 도달)', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, email: 'admin@example.com' });
    const res = await uploadPOST(
      req('http://localhost/api/images/upload', { method: 'POST', body: new FormData() })
    );
    expect(res.status).toBe(400);
  });
});
