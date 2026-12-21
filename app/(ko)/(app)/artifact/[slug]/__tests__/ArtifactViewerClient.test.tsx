// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ArtifactViewerClient from '../ArtifactViewerClient';

const authState = vi.hoisted(() => ({
  user: { getIdToken: async () => 'token' } as { getIdToken: () => Promise<string> } | null,
  isAuthorized: true,
}));

vi.mock('@/lib/auth/AuthContext', () => ({
  useAuth: () => ({ user: authState.user, isAuthorized: authState.isAuthorized, loading: false }),
}));

function artifact(id: string, title: string, visibility: 'public' | 'private') {
  return { id, title, kind: 'html', html: '<p>hi</p>', visibility };
}

function okJson(body: unknown) {
  return { ok: true, status: 200, json: async () => body };
}

describe('ArtifactViewerClient slug 교체 (PR #107 review)', () => {
  beforeEach(() => {
    authState.user = { getIdToken: async () => 'token' };
    authState.isAuthorized = true;
    vi.restoreAllMocks();
  });

  it('slug 교체 중에는 이전 아티팩트 제목·메뉴를 렌더링하지 않는다', async () => {
    global.fetch = vi.fn((url: string) => {
      if (url.endsWith('/a')) return Promise.resolve(okJson(artifact('a', '제목 A', 'private')));
      return new Promise(() => {}); // b fetch는 끝나지 않음
    }) as never;

    const { rerender } = render(<ArtifactViewerClient slug="a" />);
    expect(await screen.findByText('제목 A')).toBeDefined();
    expect(screen.getByLabelText('공유 및 설정')).toBeDefined();

    rerender(<ArtifactViewerClient slug="b" />);
    // 이전 상태로 새 slug에 쓰기 가능한 메뉴가 남아 있으면 안 된다
    expect(screen.queryByText('제목 A')).toBeNull();
    expect(screen.queryByLabelText('공유 및 설정')).toBeNull();
  });

  it('PUT 진행 중 교체되면 완료 결과가 새 아티팩트 상태를 덮어쓰지 않는다', async () => {
    let resolvePut: (v: unknown) => void = () => {};
    global.fetch = vi.fn((url: string, init?: { method?: string }) => {
      if (init?.method === 'PUT') return new Promise((r) => (resolvePut = r));
      if (url.endsWith('/a')) return Promise.resolve(okJson(artifact('a', '제목 A', 'private')));
      return Promise.resolve(okJson(artifact('b', '제목 B', 'private')));
    }) as never;

    const { rerender } = render(<ArtifactViewerClient slug="a" />);
    expect(await screen.findByText('제목 A')).toBeDefined();
    fireEvent.click(screen.getByLabelText('공유 및 설정'));
    fireEvent.click(screen.getByRole('button', { name: /비공개/ })); // a: private → public PUT 시작

    rerender(<ArtifactViewerClient slug="b" />);
    expect(await screen.findByText('제목 B')).toBeDefined();

    resolvePut({ ok: true, status: 200 });
    await waitFor(() => expect(screen.getByText('제목 B')).toBeDefined());
    fireEvent.click(screen.getByLabelText('공유 및 설정'));
    // b는 원래 비공개 — a 대상 연산 결과(공개)로 오염되면 안 된다
    expect(screen.getByRole('button', { name: /비공개/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: /^공개$/ })).toBeNull();
  });
  it('비로그인 상태에서는 목록 버튼이 비활성화되고, 로그인하면 링크가 된다', async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve(okJson(artifact('a', '제목 A', 'public')))
    ) as never;

    authState.user = null;
    authState.isAuthorized = false;
    const { rerender } = render(<ArtifactViewerClient slug="a" />);
    expect(await screen.findByText('제목 A')).toBeDefined();
    const disabled = screen.getByText('목록');
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    expect(disabled.closest('a')).toBeNull();

    authState.user = { getIdToken: async () => 'token' };
    rerender(<ArtifactViewerClient slug="a" />);
    await waitFor(() => expect(screen.getByText('목록').closest('a')?.getAttribute('href')).toBe('/artifact'));
  });
});
