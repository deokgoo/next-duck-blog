import { notFound } from 'next/navigation';

/**
 * 매칭되지 않는 en URL을 잡아 locale별 not-found를 렌더링하기 위한 catch-all.
 *
 * Next.js는 root layout이 없는 다중 route-group 구조에서 전역 not-found를
 * 지원하지 않는다(vercel/next.js#55191). 매칭되지 않는 URL은 root
 * not-found.tsx로 폴백되어야 하는데, 이 프로젝트는 root layout이 없어
 * `(en)/en/not-found.tsx`가 매칭되지 않는 URL에서 동작하지 않는다.
 * catch-all 라우트가 해당 URL을 이 세그먼트로 라우팅하면 notFound()가
 * `(en)/en/not-found.tsx`를 트리거한다.
 */
export default function EnCatchAllNotFound() {
  notFound();
}