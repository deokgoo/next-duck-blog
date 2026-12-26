'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * 수신거부 폼 — 메일 하단 링크(?email=...&token=...)로 접속한 경우에만
 * 해지 버튼을 보여준다. 토큰 없는 직접 접속에서는 이메일 입력으로
 * 해지할 수 없다 (제3자가 남의 구독을 끊는 것을 막기 위함).
 */
export default function UnsubscribeForm() {
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';
  const token = searchParams.get('token') || '';

  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('loading');
    try {
      const res = await fetch('/api/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, token }),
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

  if (status === 'done') {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-6 text-green-800">
        <p className="font-semibold">수신 거부가 완료되었습니다.</p>
        <p className="mt-2 text-sm">
          더 이상 뉴스레터 이메일을 받지 않으십니다. 다시 구독하고 싶으시면 언제든 블로그에서
          구독해 주세요.
        </p>
      </div>
    );
  }

  if (!email || !token) {
    return (
      <p className="text-gray-600">
        수신 거부는 뉴스레터 메일 하단의 &lsquo;수신 거부&rsquo; 링크를 통해서만 할 수 있습니다.
        받으신 메일에서 링크를 눌러 주세요.
      </p>
    );
  }

  return (
    <>
      <p className="mb-6 text-gray-600">
        <span className="font-medium text-gray-900">{email}</span> 주소의 뉴스레터 구독을
        해지합니다.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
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
  );
}
