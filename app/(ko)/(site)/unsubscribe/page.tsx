import { Suspense } from 'react';
import type { Metadata } from 'next';
import UnsubscribeForm from './UnsubscribeForm';

export const metadata: Metadata = {
  title: '뉴스레터 수신 거부',
  robots: { index: false, follow: false },
};

export default function UnsubscribePage() {
  return (
    <div className="container mx-auto max-w-md px-4 py-16">
      <h1 className="mb-4 text-3xl font-bold">뉴스레터 수신 거부</h1>
      <Suspense fallback={<p className="text-gray-600">불러오는 중...</p>}>
        <UnsubscribeForm />
      </Suspense>
    </div>
  );
}
