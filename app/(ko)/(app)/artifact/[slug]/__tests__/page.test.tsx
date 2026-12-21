// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ArtifactViewerPage from '../page';

vi.mock('@/lib/firebaseAdmin', () => ({
  db: {
    collection: () => ({
      doc: () => ({
        get: async () => ({
          exists: true,
          data: () => ({ title: '만료됨', visibility: 'public', expiresAt: Date.now() - 1000 }),
        }),
        delete: async () => {},
      }),
    }),
  },
}));

vi.mock('../ArtifactViewerClient', () => ({
  default: () => <div>viewer</div>,
}));

describe('ArtifactViewerPage 만료 안내', () => {
  it('만료 화면에는 목록으로 돌아가는 링크가 없다', async () => {
    render(await ArtifactViewerPage({ params: Promise.resolve({ slug: 'gone' }) }));
    expect(screen.getByText('만료되어 삭제된 아티팩트입니다.')).toBeDefined();
    expect(screen.queryByText('목록으로 돌아가기')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
