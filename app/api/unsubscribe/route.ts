import { NextRequest, NextResponse } from 'next/server';
import {
  normalizeEmail,
  unsubscribeSecretFromEnv,
  verifyUnsubscribeToken,
} from '@/lib/unsubscribe-token.mjs';

/**
 * 뉴스레터 수신거부 API
 *
 * 메일 하단 링크에 담긴 서명 토큰(email + token)이 유효할 때만
 * Buttondown에서 해당 구독자를 삭제(구독 해지)한다. 이메일 주소만으로는
 * 해지할 수 없으므로 제3자가 남의 구독을 끊을 수 없다.
 *
 * - 토큰 무효: 400 (구독자 존재 여부는 조회 전에 차단되므로 노출되지 않음)
 * - 토큰 유효 + 구독자 없음: 이미 해지된 상태로 보고 성공 응답
 * - Buttondown 조회/삭제 실패: 성공으로 위장하지 않고 502를 반환해 재시도를 유도
 */
export async function POST(req: NextRequest) {
  try {
    const { email, token } = await req.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const BUTTONDOWN_API_KEY = process.env.BUTTONDOWN_API_KEY;
    const secret = unsubscribeSecretFromEnv();

    if (!BUTTONDOWN_API_KEY || !secret) {
      return NextResponse.json({ error: 'Newsletter configuration missing' }, { status: 500 });
    }

    const normalizedEmail = normalizeEmail(email);

    if (!verifyUnsubscribeToken(normalizedEmail, token, secret)) {
      return NextResponse.json(
        {
          error:
            '유효하지 않은 수신 거부 링크입니다. 뉴스레터 메일 하단의 수신 거부 링크를 이용해 주세요.',
        },
        { status: 400 }
      );
    }

    // 이메일로 구독자 조회
    const lookupRes = await fetch(
      `https://api.buttondown.email/v1/subscribers/${encodeURIComponent(normalizedEmail)}`,
      {
        headers: { Authorization: `Token ${BUTTONDOWN_API_KEY}` },
      }
    );

    if (lookupRes.status === 404) {
      // 이미 해지됐거나 구독한 적 없는 주소 — 해지 완료 상태와 동일하게 취급
      return NextResponse.json({ message: '구독이 해지되었습니다.' });
    }

    if (!lookupRes.ok) {
      console.error('Unsubscribe lookup failed:', lookupRes.status);
      return NextResponse.json(
        { error: '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
        { status: 502 }
      );
    }

    const subscriber = await lookupRes.json();
    if (subscriber?.id) {
      const deleteRes = await fetch(
        `https://api.buttondown.email/v1/subscribers/${subscriber.id}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Token ${BUTTONDOWN_API_KEY}` },
        }
      );

      if (!deleteRes.ok && deleteRes.status !== 404) {
        console.error('Unsubscribe delete failed:', deleteRes.status);
        return NextResponse.json(
          { error: '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({ message: '구독이 해지되었습니다.' });
  } catch (error) {
    console.error('Unsubscribe error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
