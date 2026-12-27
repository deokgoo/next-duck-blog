import type { Metadata } from 'next';

import PinManagerClient from './PinManagerClient';

export const metadata: Metadata = {
  title: '고정 관리',
};

export default function AdminPinsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 xl:px-8">
      <div className="space-y-6 pt-6 pb-8 md:space-y-12">
        <PinManagerClient />
      </div>
    </div>
  );
}