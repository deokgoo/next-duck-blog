import type { Metadata } from 'next';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ArtifactListClient from './ArtifactListClient';

export const metadata: Metadata = {
  title: '아티팩트',
  robots: {
    index: false,
    follow: false,
  },
};

export default function ArtifactPage() {
  return (
    <ProtectedRoute>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <h1 className="mb-2 text-2xl font-bold text-gray-900 dark:text-white">아티팩트</h1>
        <p className="mb-8 text-sm text-gray-500 dark:text-gray-400">
          생성된 아티팩트 목록 — 즐겨찾기, 유지기간(TTL), 만료 필터, 일괄 삭제
        </p>
        <ArtifactListClient />
      </div>
    </ProtectedRoute>
  );
}