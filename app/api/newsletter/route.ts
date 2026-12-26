import { NextRequest, NextResponse } from 'next/server';
import { sendWelcomeEmail } from '@/lib/email';

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const BUTTONDOWN_API_KEY = process.env.BUTTONDOWN_API_KEY;

    if (!BUTTONDOWN_API_KEY) {
      return NextResponse.json({ error: 'Newsletter configuration missing' }, { status: 500 });
    }

    // Buttondown API 호출
    const response = await fetch('https://api.buttondown.email/v1/subscribers', {
      method: 'POST',
      headers: {
        'Authorization': `Token ${BUTTONDOWN_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email_address: email, // Buttondown은 email_address 필드 사용
      }),
    });

    if (response.ok) {
      const subscriber = await response.json().catch(() => null);

      // 웰컴 이메일은 구독이 확정된 경우(type=regular)에만 보낸다.
      // 이중 opt-in이 켜져 있으면 신규 구독자는 unactivated 상태로 생성되고
      // 확인 메일의 링크를 눌러야 확정되므로, 그 전에 "구독 완료" 메일을
      // 보내면 미확인 주소(남의 이메일 포함)로 메일이 나간다.
      const confirmed = subscriber?.type === 'regular';
      if (confirmed) {
        // 발송 실패해도 구독 응답에는 영향 없음 (sendWelcomeEmail 내부에서 처리)
        await sendWelcomeEmail(email);
      }

      return NextResponse.json({
        message: confirmed
          ? 'Successfully subscribed!'
          : 'Almost there! Please check your email to confirm your subscription.',
        pendingConfirmation: !confirmed,
      });
    } else {
      const errorData = await response.json();
      console.error('Buttondown API error:', errorData);
      console.error('Response status:', response.status);

      // 상세한 에러 정보 반환 (디버깅용)
      if (errorData.code === 'subscriber_blocked') {
        return NextResponse.json({
          error: 'This email address cannot be subscribed',
          details: errorData.detail || 'Email blocked by Buttondown',
          code: errorData.code
        }, { status: 400 });
      }

      if (errorData.code === 'duplicate_subscriber') {
        return NextResponse.json({
          error: 'This email is already subscribed',
          code: errorData.code
        }, { status: 400 });
      }

      // 기타 에러들도 상세 정보 포함
      return NextResponse.json({
        error: 'Failed to subscribe',
        details: errorData.detail || 'Unknown error',
        code: errorData.code || 'unknown'
      }, { status: 500 });
    }
  } catch (error) {
    console.error('Newsletter subscription error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// GET 요청 처리 (필요한 경우)
export async function GET() {
  return NextResponse.json({ message: 'Newsletter API endpoint' });
}
