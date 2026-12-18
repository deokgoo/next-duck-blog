/**
 * 아티팩트 renderedHtml 캐시 유틸 (ADR 0008).
 *
 * node:crypto 의존이라 서버 전용이다 — lib/artifacts.ts는 클라이언트에서도
 * 임포트되므로 순수 함수만 두고, 해시/크기 계산은 이 모듈에 분리했다.
 * scripts/*.mjs는 같은 알고리즘(SHA-256 hex)을 인라인 구현하며,
 * lib/__tests__/artifacts.test.ts의 벡터 테스트로 동등성을 고정한다.
 */
import { createHash } from 'node:crypto';

/**
 * spec + renderedHtml 합산 크기 상한 (bytes, UTF-8).
 * Firestore 문서 한도 1MiB에서 다른 필드 여유를 뺀 값. 정적 출력은 수십 KB가
 * 정상이므로 상한 초과는 번들 모드 산출물(약 1MB)을 잘못 올린 신호로 취급한다.
 */
export const RENDERED_CACHE_MAX_BYTES = 900_000;

/** spec 문자열의 SHA-256 hex — renderedHtml 캐시 무효화 판정용 */
export function specHash(spec: string): string {
  return createHash('sha256').update(spec, 'utf8').digest('hex');
}

/** spec + renderedHtml 합산 UTF-8 byte 길이 */
export function renderedCacheBytes(spec: string, renderedHtml: string): number {
  return Buffer.byteLength(spec, 'utf8') + Buffer.byteLength(renderedHtml, 'utf8');
}

export function renderedCacheSizeOk(spec: string, renderedHtml: string): boolean {
  return renderedCacheBytes(spec, renderedHtml) <= RENDERED_CACHE_MAX_BYTES;
}

/**
 * PUT의 spec/renderedHtml 교체 규칙 (ADR 0008):
 * - spec + renderedHtml 동시 → 원자적 교체, 새 spec 기준 해시 재계산
 * - spec만 → 기존 캐시 무효화 (renderedHtml/specHash/rendererVersion/renderedAt을 null로)
 * - renderedHtml만 → 현재 spec 기준으로 해시 재계산 (spec 없으면 오류)
 * 합산 크기 상한 초과 시 오류.
 */
export function computeCacheUpdates(input: {
  currentSpec?: string;
  newSpec?: string;
  newRenderedHtml?: string;
  rendererVersion?: string;
  now: number;
}): { updates?: Record<string, unknown>; error?: string } {
  const { currentSpec, newSpec, newRenderedHtml, rendererVersion, now } = input;
  // 빈 문자열은 명시적 거부 (PR #97 review): falsy로 취급하면 캐시 무효화 없이
  // 성공 응답이 나가 낡은 renderedHtml이 계속 서빙된다.
  if (newSpec === '') return { error: 'spec must be a non-empty string' };
  if (newRenderedHtml === '') return { error: 'renderedHtml must be a non-empty string' };
  if (!newSpec && !newRenderedHtml) return { updates: {} };

  const finalSpec = newSpec ?? currentSpec;
  const finalRenderedHtml = newRenderedHtml ?? null;

  if (finalRenderedHtml) {
    if (typeof finalSpec !== 'string') {
      return { error: 'renderedHtml requires spec' };
    }
    if (!renderedCacheSizeOk(finalSpec, finalRenderedHtml)) {
      return {
        error: `spec + renderedHtml exceeds ${RENDERED_CACHE_MAX_BYTES} bytes — bundle-mode output?`,
      };
    }
  }

  const versionField = {
    rendererVersion: typeof rendererVersion === 'string' ? rendererVersion : null,
  };

  if (newSpec && newRenderedHtml) {
    return {
      updates: {
        spec: newSpec,
        kind: 'spec',
        renderedHtml: newRenderedHtml,
        specHash: specHash(newSpec),
        ...versionField,
        renderedAt: now,
      },
    };
  }
  if (newSpec) {
    // spec만 교체 — 낡은 캐시가 서빙되지 않게 무효화
    return {
      updates: {
        spec: newSpec,
        kind: 'spec',
        renderedHtml: null,
        specHash: null,
        rendererVersion: null,
        renderedAt: null,
      },
    };
  }
  // renderedHtml만 교체 — 현재 spec 기준 해시 재계산
  return {
    updates: {
      renderedHtml: newRenderedHtml,
      specHash: specHash(finalSpec as string),
      ...versionField,
      renderedAt: now,
    },
  };
}