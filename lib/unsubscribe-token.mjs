/**
 * unsubscribe-token.mjs
 *
 * 뉴스레터 수신거부 링크 서명 토큰 (순수 함수, node:crypto만 사용)
 * - app 코드: app/api/unsubscribe/route.ts, lib/email.ts 에서 import
 * - 스크립트: scripts/send-broadcast.mjs, scripts/send-welcome-existing.mjs 에서 import
 *
 * 토큰은 이메일 주소에 대한 HMAC-SHA256 서명이다. 메일을 받은 본인만
 * 유효한 링크를 가지므로, 이메일 주소만 아는 제3자는 구독을 해지할 수 없다.
 * secret은 UNSUBSCRIBE_SECRET 환경변수가 있으면 그것을, 없으면
 * BUTTONDOWN_API_KEY를 쓴다 (양쪽 모두 서버 전용 값). secret을 교체하면
 * 기존 메일의 수신거부 링크는 무효가 된다.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

export function normalizeEmail(email) {
  return String(email || '')
    .trim()
    .toLowerCase();
}

/** 환경변수에서 토큰 서명용 secret을 고른다. 없으면 null. */
export function unsubscribeSecretFromEnv(env = process.env) {
  return env.UNSUBSCRIBE_SECRET || env.BUTTONDOWN_API_KEY || null;
}

export function createUnsubscribeToken(email, secret) {
  return createHmac('sha256', secret)
    .update(`unsubscribe:v1:${normalizeEmail(email)}`)
    .digest('hex');
}

export function verifyUnsubscribeToken(email, token, secret) {
  if (!secret || typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
    return false;
  }
  const expected = Buffer.from(createUnsubscribeToken(email, secret), 'hex');
  const actual = Buffer.from(token, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function buildUnsubscribeUrl(siteUrl, email, secret) {
  const base = String(siteUrl || '').replace(/\/$/, '');
  const params = new URLSearchParams({
    email: normalizeEmail(email),
    token: createUnsubscribeToken(email, secret),
  });
  return `${base}/unsubscribe?${params.toString()}`;
}
