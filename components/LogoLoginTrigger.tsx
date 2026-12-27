'use client';

import { useRef } from 'react';
import { useRouter } from 'next/navigation';

const TAP_WINDOW_MS = 1500;
const TAP_THRESHOLD = 5;

/**
 * 숨겨진 로그인 진입로: 로고를 1.5초 안에 5탭하면 /login으로 보낸다.
 * 공개 화면에 아무 흔적을 남기지 않으면서 모바일·데스크톱에서 동일하게 동작한다.
 * 1~4탭은 기존 홈 이동을 그대로 유지하고 5탭째만 가로챈다.
 */
export default function LogoLoginTrigger({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const taps = useRef(0);
  const lastTapAt = useRef(0);

  const handleTap = (e: React.MouseEvent) => {
    const now = Date.now();
    taps.current = now - lastTapAt.current > TAP_WINDOW_MS ? 1 : taps.current + 1;
    lastTapAt.current = now;
    if (taps.current >= TAP_THRESHOLD) {
      e.preventDefault();
      taps.current = 0;
      router.push('/login');
    }
  };

  return (
    <div className="flex items-center justify-between" onClick={handleTap}>
      {children}
    </div>
  );
}