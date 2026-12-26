'use client';

import React, { useState } from 'react';
import Head from 'next/head';

export default function UnsubscribePage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('loading');
    try {
      const res = await fetch('/api/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatus('done');
        setMessage(data.message || '구독이 해지되었습니다.');
      } else {
        setStatus('error');
        setMessage(data.error || '오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } catch {
      setStatus('error');
      setMessage('오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  return (
    <>
      <Head>
        <title>뉴스레터 수신 거부</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="container mx-auto max-w-md px-4 py-16">
        <h1 className="mb-4 text-3xl font-bold">뉴스레터 수신 거부</h1>

        {status === 'done' ? (
          <div className="rounded-lg border border-green-200 bg-green-50 p-6 text-green-800">
            <p className="font-semibold">수신 거부가 완료되었습니다.</p>
            <p className="mt-2 text-sm">
              더 이상 뉴스레터 이메일을 받지 않으십니다. 다시 구독하고 싶으시면 언제든 블로그에서
              구독해 주세요.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-6 text-gray-600">
              이메일 주소를 입력하시면 뉴스레터 구독이 해지됩니다.
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="구독하신 이메일 주소"
                className="w-full rounded-md border border-gray-300 px-4 py-2 focus:border-blue-500 focus:outline-none"
                disabled={status === 'loading'}
              />
              <button
                type="submit"
                disabled={status === 'loading'}
                className="w-full rounded-md bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {status === 'loading' ? '처리 중...' : '수신 거부'}
              </button>
            </form>
            {status === 'error' && <p className="mt-4 text-sm text-red-600">{message}</p>}
          </>
        )}
      </div>
    </>
  );
}