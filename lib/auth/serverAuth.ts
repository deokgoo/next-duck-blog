import { NextRequest } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';

export async function verifyAuth(request: NextRequest) {
  const authHeader = request.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.split('Bearer ')[1];

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    return decodedToken;
  } catch (error) {
    console.error('Error verifying auth token:', error);
    return null;
  }
}

/**
 * 관리자 권한 확인: Firebase 토큰 검증 + 이메일 화이트리스트 대조.
 * 클라이언트(AuthContext.tsx)와 동일한 NEXT_PUBLIC_ADMIN_EMAILS 소스를 사용한다.
 * 실패 시 401/403 NextResponse를 반환하므로 라우트에서는 그대로 반환하면 된다.
 */
export async function requireAdmin(
  request: NextRequest
): Promise<
  { ok: true; email: string } | { ok: false; response: Response }
> {
  const decoded = await verifyAuth(request);
  if (!decoded) {
    return { ok: false, response: Response.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const allowed = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim())
    .filter(Boolean);

  const email = decoded.email || '';
  if (!email || !allowed.includes(email)) {
    return { ok: false, response: Response.json({ error: 'Forbidden' }, { status: 403 }) };
  }

  return { ok: true, email };
}
