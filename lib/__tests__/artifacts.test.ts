import { describe, it, expect } from 'vitest';
import { toMeta, canUseRenderedCache, resolveCacheVerdict, isExpired, computeTtlUpdate, TTL_PRESETS, ttlStatus, ttlExpiresAt, artifactPutErrorMessage } from '@/lib/artifacts';
import {
  specHash,
  renderedCacheBytes,
  renderedCacheSizeOk,
  computeCacheUpdates,
  RENDERED_CACHE_MAX_BYTES,
} from '@/lib/artifactHash';

describe('toMeta', () => {
  it('html/spec/renderedHtml을 모두 제거한다', () => {
    const meta = toMeta({
      id: 'abc12345',
      title: '테스트',
      kind: 'spec',
      spec: '{"root":"Stack"}',
      html: '<html></html>',
      renderedHtml: '<html>rendered</html>',
      specHash: 'deadbeef',
      rendererVersion: '0.2.0',
      renderedAt: 123,
      summary: '요약',
      visibility: 'public',
      createdAt: 1,
      updatedAt: 2,
    });
    expect(meta).not.toHaveProperty('html');
    expect(meta).not.toHaveProperty('spec');
    expect(meta).not.toHaveProperty('renderedHtml');
    // 메타에는 남아도 되는 필드
    expect(meta).toMatchObject({ id: 'abc12345', title: '테스트', kind: 'spec', specHash: 'deadbeef' });
  });

  it('favorite/expiresAt은 메타에 그대로 남는다 (목록 필터·배지용)', () => {
    const meta = toMeta({
      id: 'abc12345',
      title: '테스트',
      favorite: true,
      expiresAt: 1700000000000,
      visibility: 'public',
      createdAt: 1,
      updatedAt: 2,
    });
    expect(meta).toMatchObject({ favorite: true, expiresAt: 1700000000000 });
  });
});

describe('specHash', () => {
  it('빈 문자열 — 외부 shasum과 동일한 공백 벡터', () => {
    expect(specHash('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('샘플 spec — shasum -a 256 벡터로 알고리즘 고정', () => {
    // printf '%s' '{"root":"Stack","elements":{}}' | shasum -a 256
    expect(specHash('{"root":"Stack","elements":{}}')).toBe(
      '40624da14945b5a0ef845460e9c711edf8989c4b1c990a917e0646e054a4d93a'
    );
  });

  it('UTF-8 멀티바이트 문자열도 일관되다', () => {
    expect(specHash('한글 스펙')).toBe(specHash('한글 스펙'));
    expect(specHash('한글 스펙')).toHaveLength(64);
  });
});

describe('renderedCacheSizeOk', () => {
  it('합산 byte 길이를 계산한다', () => {
    expect(renderedCacheBytes('abc', '한글')).toBe(3 + 6);
  });

  it('경계값: 정확히 상한이면 통과, 1byte 초과면 거부', () => {
    const pad = (n: number) => 'a'.repeat(n);
    expect(renderedCacheSizeOk(pad(450_000), pad(450_000))).toBe(true); // = 900,000
    expect(renderedCacheSizeOk(pad(450_000), pad(450_001))).toBe(false); // = 900,001
  });

  it('번들 모드 산출물(약 1MB)은 거부한다', () => {
    const spec = '{"root":"Stack"}';
    const bundleHtml = '<html>' + 'x'.repeat(1_000_000) + '</html>';
    expect(renderedCacheSizeOk(spec, bundleHtml)).toBe(false);
  });
});

describe('computeCacheUpdates', () => {
  const now = 1_700_000_000_000;
  const specV1 = '{"root":"Stack","v":1}';
  const specV2 = '{"root":"Stack","v":2}';
  const html = '<html>rendered</html>';

  it('spec + renderedHtml 동시 → 원자 교체 + 새 spec 기준 해시', () => {
    const { updates, error } = computeCacheUpdates({
      currentSpec: specV1,
      newSpec: specV2,
      newRenderedHtml: html,
      rendererVersion: '0.2.0',
      now,
    });
    expect(error).toBeUndefined();
    expect(updates).toMatchObject({
      spec: specV2,
      kind: 'spec',
      renderedHtml: html,
      specHash: specHash(specV2),
      rendererVersion: '0.2.0',
      renderedAt: now,
    });
  });

  it('spec만 교체 → 기존 캐시 무효화 (null)', () => {
    const { updates, error } = computeCacheUpdates({
      currentSpec: specV1,
      newSpec: specV2,
      now,
    });
    expect(error).toBeUndefined();
    expect(updates).toMatchObject({
      spec: specV2,
      kind: 'spec',
      renderedHtml: null,
      specHash: null,
      rendererVersion: null,
      renderedAt: null,
    });
  });

  it('renderedHtml만 → 현재 spec 기준 해시 재계산', () => {
    const { updates, error } = computeCacheUpdates({
      currentSpec: specV1,
      newRenderedHtml: html,
      rendererVersion: '0.2.0',
      now,
    });
    expect(error).toBeUndefined();
    expect(updates).toMatchObject({
      renderedHtml: html,
      specHash: specHash(specV1),
      rendererVersion: '0.2.0',
      renderedAt: now,
    });
    expect(updates).not.toHaveProperty('spec');
  });

  it('renderedHtml만 왔는데 spec이 없으면 오류', () => {
    const { updates, error } = computeCacheUpdates({ newRenderedHtml: html, now });
    expect(error).toBe('renderedHtml requires spec');
    expect(updates).toBeUndefined();
  });

  it('합산 크기 상한 초과 → 오류 (번들 모드 산출물 케이스)', () => {
    const bundleHtml = '<html>' + 'x'.repeat(1_000_000) + '</html>';
    const { updates, error } = computeCacheUpdates({
      currentSpec: specV1,
      newSpec: specV1,
      newRenderedHtml: bundleHtml,
      now,
    });
    expect(error).toContain(String(RENDERED_CACHE_MAX_BYTES));
    expect(updates).toBeUndefined();
  });

  it('spec/renderedHtml 둘 다 없으면 변경 없음', () => {
    const { updates, error } = computeCacheUpdates({ currentSpec: specV1, now });
    expect(error).toBeUndefined();
    expect(updates).toEqual({});
  });

  it('빈 문자열 spec/renderedHtml은 명시적 거부 (PR #97 review)', () => {
    // falsy로 취급하면 캐시 무효화 없이 성공 → 낡은 renderedHtml이 계속 서빙되는 문제
    const spec = computeCacheUpdates({ currentSpec: specV1, newSpec: '', now });
    expect(spec.error).toContain('non-empty');
    expect(spec.updates).toBeUndefined();
    const html = computeCacheUpdates({ currentSpec: specV1, newSpec: specV1, newRenderedHtml: '', now });
    expect(html.error).toContain('non-empty');
    expect(html.updates).toBeUndefined();
  });

  it('rendererVersion 없으면 null', () => {
    const { updates } = computeCacheUpdates({ newSpec: specV1, newRenderedHtml: html, now });
    expect(updates).toMatchObject({ rendererVersion: null });
  });
});

describe('canUseRenderedCache', () => {
  it('kind=spec + spec + renderedHtml + specHash 존재 → true', () => {
    expect(canUseRenderedCache({ kind: 'spec', spec: '{"root":"Stack","v":1}', renderedHtml: '<html></html>', specHash: 'abc' })).toBe(true);
  });

  it('renderedHtml 없거나 specHash 없거나 빈 문자열 → false', () => {
    expect(canUseRenderedCache({ kind: 'spec', specHash: 'abc' })).toBe(false);
    expect(canUseRenderedCache({ kind: 'spec', renderedHtml: '<html></html>' })).toBe(false);
    expect(canUseRenderedCache({ kind: 'spec', renderedHtml: '', specHash: 'abc' })).toBe(false);
    expect(canUseRenderedCache({ kind: 'spec', renderedHtml: '<html></html>', specHash: '' })).toBe(false);
  });

  it('kind=html 또는 미지정 → false', () => {
    expect(canUseRenderedCache({ kind: 'html', renderedHtml: '<html></html>', specHash: 'abc' })).toBe(false);
    expect(canUseRenderedCache({ renderedHtml: '<html></html>', specHash: 'abc' })).toBe(false);
  });

  it('spec이 없거나 빈 문자열 → false (PR #97 review)', () => {
    // 빈 문자열의 해시면 verifySpecHash('')가 우연히 일치해 검증 없는 캐시가 서빙될 수 있다
    expect(canUseRenderedCache({ kind: 'spec', renderedHtml: '<html></html>', specHash: 'abc' })).toBe(false);
    expect(canUseRenderedCache({ kind: 'spec', spec: '', renderedHtml: '<html></html>', specHash: 'abc' })).toBe(false);
    expect(canUseRenderedCache({ kind: 'spec', spec: '{"root":"Stack","v":1}', renderedHtml: '<html></html>', specHash: 'abc' })).toBe(true);
  });
});

describe('resolveCacheVerdict', () => {
  const artifact = {
    id: 'doc-a',
    kind: 'spec' as const,
    spec: '{"v":1}',
    renderedHtml: '<html></html>',
    specHash: 'hash-a',
  };

  it('캐시 불가 문서(캐시 없음/비-spec) → none', () => {
    expect(resolveCacheVerdict(null, null)).toBe('none');
    expect(resolveCacheVerdict({ ...artifact, renderedHtml: undefined }, null)).toBe('none');
    expect(resolveCacheVerdict({ ...artifact, kind: 'html' }, null)).toBe('none');
  });

  it('캐시 후보인데 판정 없음 → pending (렌더러 마운트 금지)', () => {
    expect(resolveCacheVerdict(artifact, null)).toBe('pending');
  });

  it('같은 id+specHash의 검증 결과 → valid/invalid', () => {
    expect(resolveCacheVerdict(artifact, { id: 'doc-a', specHash: 'hash-a', ok: true })).toBe('valid');
    expect(resolveCacheVerdict(artifact, { id: 'doc-a', specHash: 'hash-a', ok: false })).toBe('invalid');
  });

  it('다른 아티팩트의 판정은 재사용하지 않음 → pending (내비게이션 전이)', () => {
    // 클라이언트 내비게이션으로 문서가 교체되면 이전 판정(id 불일치)은 무시된다
    expect(resolveCacheVerdict(artifact, { id: 'doc-b', specHash: 'hash-a', ok: true })).toBe('pending');
    // 같은 slug라도 spec이 바뀌면(specHash 불일치) 판정 무시
    expect(resolveCacheVerdict(artifact, { id: 'doc-a', specHash: 'hash-b', ok: true })).toBe('pending');
  });
});

describe('isExpired', () => {
  const now = 1_700_000_000_000;

  it('expiresAt 미설정 = 무한 → 만료 아님', () => {
    expect(isExpired({}, now)).toBe(false);
    expect(isExpired({ expiresAt: undefined }, now)).toBe(false);
  });

  it('미래 시각 → 아직 만료 아님', () => {
    expect(isExpired({ expiresAt: now + 1 }, now)).toBe(false);
  });

  it('경계(현재 시각과 동일)와 과거 → 만료', () => {
    expect(isExpired({ expiresAt: now }, now)).toBe(true);
    expect(isExpired({ expiresAt: now - 1 }, now)).toBe(true);
  });

  it('null은 typeof number가 아니므로 만료 아님 (무한 전환 관례)', () => {
    expect(isExpired({ expiresAt: null as unknown as number }, now)).toBe(false);
  });
});

describe('computeTtlUpdate', () => {
  const now = 1_700_000_000_000;

  it('ttlHours 키 없음 → 변경 없음', () => {
    expect(computeTtlUpdate({}, now)).toEqual({ updates: {} });
    expect(computeTtlUpdate({ title: 'x' }, now)).toEqual({ updates: {} });
  });

  it('ttlHours null → 무한 전환 (expiresAt = null)', () => {
    expect(computeTtlUpdate({ ttlHours: null }, now)).toEqual({ updates: { expiresAt: null } });
  });

  it('양의 정수 시간 → 지금부터 N시간 후 만료 시각', () => {
    expect(computeTtlUpdate({ ttlHours: 24 }, now)).toEqual({ updates: { expiresAt: now + 24 * 3_600_000 } });
    expect(computeTtlUpdate({ ttlHours: 1 }, now)).toEqual({ updates: { expiresAt: now + 3_600_000 } });
  });

  it('비정상 입력 → 오류', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '24', true]) {
      const r = computeTtlUpdate({ ttlHours: bad }, now);
      expect('error' in r).toBe(true);
    }
  });
});

describe('TTL_PRESETS', () => {
  it('첫 항목은 무한(null), 나머지는 양의 시간', () => {
    expect(TTL_PRESETS[0].hours).toBeNull();
    for (const p of TTL_PRESETS.slice(1)) {
      expect(typeof p.hours).toBe('number');
      expect(p.hours!).toBeGreaterThan(0);
    }
  });
});

describe('ttlStatus', () => {
  const now = 1_700_000_000_000;

  it('expiresAt 미설정 → 무한', () => {
    expect(ttlStatus({}, now)).toEqual({ text: '무한', tone: 'gray' });
  });

  it('expiresAt null(무한 전환 저장값)·NaN·Infinity → 무한', () => {
    expect(ttlStatus({ expiresAt: null as unknown as number }, now)).toEqual({ text: '무한', tone: 'gray' });
    expect(ttlStatus({ expiresAt: Number.NaN }, now)).toEqual({ text: '무한', tone: 'gray' });
    expect(ttlStatus({ expiresAt: Number.POSITIVE_INFINITY }, now)).toEqual({ text: '무한', tone: 'gray' });
  });

  it('과거 시각 → 만료', () => {
    expect(ttlStatus({ expiresAt: now - 1 }, now)).toEqual({ text: '만료', tone: 'red' });
  });

  it('남은 시간을 일/시간/분 단위로 변환', () => {
    expect(ttlStatus({ expiresAt: now + 26 * 3_600_000 }, now).text).toBe('1일 남음');
    expect(ttlStatus({ expiresAt: now + 5 * 3_600_000 }, now).text).toBe('5시간 남음');
    expect(ttlStatus({ expiresAt: now + 90_000 }, now).text).toBe('1분 남음');
  });
});

describe('ttlExpiresAt', () => {
  const now = 1_700_000_000_000;

  it('null → undefined (무한 전환)', () => {
    expect(ttlExpiresAt(null, now)).toBeUndefined();
  });

  it('양의 시간 → 지금부터 N시간 후 만료 시각', () => {
    expect(ttlExpiresAt(24, now)).toBe(now + 24 * 3_600_000);
    expect(ttlExpiresAt(1, now)).toBe(now + 3_600_000);
  });
});
describe('artifactPutErrorMessage', () => {
  it('401/403은 권한, 404는 삭제·만료, 그 외·네트워크는 일반 오류', () => {
    expect(artifactPutErrorMessage(401)).toContain('관리자 권한');
    expect(artifactPutErrorMessage(403)).toContain('관리자 권한');
    expect(artifactPutErrorMessage(404)).toContain('삭제됐거나 만료');
    expect(artifactPutErrorMessage(500)).toContain('다시 시도');
    expect(artifactPutErrorMessage(null)).toContain('다시 시도');
  });
});
