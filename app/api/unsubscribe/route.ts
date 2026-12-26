import { NextRequest, NextResponse } from 'next/server';

/**
 * 뉴스레터 수신거부 API
 *
 * 이메일 주소를 받아 Buttondown에서 해당 구독자를 조회 후 삭제(구독 해지)한다.
 * 이메일 존재 여부를 노출하지 않도록 성공/실패와 무관하게 동일한 응답을 반환한다.
 */
export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const BUTTONDOWN_API_KEY = process.env.BUTTONDOWN_API_KEY;

    if (!BUTTONDOWN_API_KEY) {
      return NextResponse.json({ error: 'Newsletter configuration missing' }, { status: 500 });
    }

    // 이메일로 구독자 조회
    const lookupRes = await fetch(
      `https://api.buttondown.email/v1/subscribers/${encodeURIComponent(email)}`,
      {
        headers: { Authorization: `Token ${BUTTONDOWN_API_KEY}` },
      }
    );

    // 구독자가 존재하면 삭제 (미확인/unactivated 포함 어떤 상태든 해지 가능)
    if (lookupRes.ok) {
      const subscriber = await lookupRes.json();
      if (subscriber?.id) {
        await fetch(`https://api.buttondown.email/v1/subscribers/${subscriber.id}`, {
          method: 'DELETE',
          headers: { Authorization: `Token ${BUTTONDOWN_API_KEY}` },
        });
      }
    }

    // 존재 여부 노출 방지를 위해 항상 동일한 성공 응답
    return NextResponse.json({ message: '구독이 해지되었습니다.' });
  } catch (error) {
    console.error('Unsubscribe error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}