import { describe, it, expect } from 'vitest';
// @ts-expect-error -- .mjs 모듈은 타입 선언이 없다 (email-templates.mjs와 동일 패턴)
import {
  createUnsubscribeToken,
  verifyUnsubscribeToken,
  buildUnsubscribeUrl,
  unsubscribeSecretFromEnv,
} from '../unsubscribe-token.mjs';

const SECRET = 'test-secret';

describe('unsubscribe token', () => {
  it('본인 이메일로 만든 토큰은 검증에 통과한다', () => {
    const token = createUnsubscribeToken('user@example.com', SECRET);
    expect(verifyUnsubscribeToken('user@example.com', token, SECRET)).toBe(true);
  });

  it('이메일 대소문자·공백 차이는 정규화된다', () => {
    const token = createUnsubscribeToken(' User@Example.com ', SECRET);
    expect(verifyUnsubscribeToken('user@example.com', token, SECRET)).toBe(true);
  });

  it('다른 이메일의 토큰으로는 해지할 수 없다', () => {
    const token = createUnsubscribeToken('attacker@example.com', SECRET);
    expect(verifyUnsubscribeToken('victim@example.com', token, SECRET)).toBe(false);
  });

  it('토큰이 없거나 형식이 틀리면 거부한다', () => {
    expect(verifyUnsubscribeToken('user@example.com', undefined, SECRET)).toBe(false);
    expect(verifyUnsubscribeToken('user@example.com', '', SECRET)).toBe(false);
    expect(verifyUnsubscribeToken('user@example.com', 'not-a-token', SECRET)).toBe(false);
    expect(verifyUnsubscribeToken('user@example.com', 'a'.repeat(64), SECRET)).toBe(false);
  });

  it('secret이 다르면 거부한다', () => {
    const token = createUnsubscribeToken('user@example.com', SECRET);
    expect(verifyUnsubscribeToken('user@example.com', token, 'other-secret')).toBe(false);
    expect(verifyUnsubscribeToken('user@example.com', token, null)).toBe(false);
  });

  it('수신거부 URL에 이메일과 토큰이 들어간다', () => {
    const url = new URL(buildUnsubscribeUrl('https://duckblog.dev/', 'User@Example.com', SECRET));
    expect(url.pathname).toBe('/unsubscribe');
    expect(url.searchParams.get('email')).toBe('user@example.com');
    expect(
      verifyUnsubscribeToken(
        url.searchParams.get('email'),
        url.searchParams.get('token'),
        SECRET
      )
    ).toBe(true);
  });

  it('secret은 UNSUBSCRIBE_SECRET을 우선하고 없으면 BUTTONDOWN_API_KEY를 쓴다', () => {
    expect(
      unsubscribeSecretFromEnv({ UNSUBSCRIBE_SECRET: 's1', BUTTONDOWN_API_KEY: 's2' })
    ).toBe('s1');
    expect(unsubscribeSecretFromEnv({ BUTTONDOWN_API_KEY: 's2' })).toBe('s2');
    expect(unsubscribeSecretFromEnv({})).toBeNull();
  });
});
