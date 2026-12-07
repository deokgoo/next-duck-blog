'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const tabs = [
  { code: 'ko', label: '한국어', href: '/about' },
  { code: 'en', label: 'English', href: '/en/about' },
  { code: 'jp', label: '日本語', href: '/jp/about' },
];

const AboutLanguageTabs = () => {
  const pathname = usePathname();
  const current = tabs.find((t) => t.href === pathname)?.code ?? 'ko';

  return (
    <div className="mb-6 flex space-x-1 border-b border-v-border dark:border-v-border-dark">
      {tabs.map((t) => (
        <Link
          key={t.code}
          href={t.href}
          aria-current={t.code === current ? 'page' : undefined}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            t.code === current
              ? 'border-primary-500 text-primary-500'
              : 'border-transparent text-ink-3 hover:border-gray-300 hover:text-ink dark:text-gray-500 dark:hover:text-gray-300'
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
};

export default AboutLanguageTabs;