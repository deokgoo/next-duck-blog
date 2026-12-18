export type ArtifactVisibility = 'public' | 'private';

/** 아티팩트 종류: spec = json-render JSON 스펙, html = standalone HTML */
export type ArtifactKind = 'spec' | 'html';

export interface Artifact {
  id: string; // slug (문서 ID)
  title: string;
  description?: string;
  /** kind 미지정 = html (레거시 문서 호환) */
  kind?: ArtifactKind;
  html?: string;
  /** kind === 'spec'일 때: JSON 스펙 문자열 */
  spec?: string;
  /** 발행 시점 정적 HTML 캐시 (ADR 0008). specHash가 현재 spec과 일치할 때 뷰어가 이 HTML을 그대로 서빙 */
  renderedHtml?: string;
  /** spec 문자열의 SHA-256 hex — renderedHtml 캐시 무효화 판정용 */
  specHash?: string;
  /** renderedHtml을 만든 렌더러 버전 */
  rendererVersion?: string;
  /** renderedHtml 생성 시각 (epoch ms) */
  renderedAt?: number;
  /** 목록/og 메타용 한 줄 요약 */
  summary?: string;
  visibility: ArtifactVisibility;
  createdAt: number;
  updatedAt: number;
}

// 목록/인덱스용: html/spec/renderedHtml 제외 (본문은 목록 응답에 싣지 않는다)
export type ArtifactMeta = Omit<Artifact, 'html' | 'spec' | 'renderedHtml'>;

export const ARTIFACTS_COLLECTION = 'artifacts';

/** kind 정규화: 없으면 html (레거시 손실 없음) */
export function artifactKind(artifact: Pick<Artifact, 'kind'>): ArtifactKind {
  return artifact.kind === 'spec' ? 'spec' : 'html';
}

export function toMeta(doc: { id: string } & Record<string, unknown>): ArtifactMeta {
  const { html: _html, spec: _spec, renderedHtml: _renderedHtml, ...rest } = { ...doc } as unknown as Artifact & { id: string };
  return rest as ArtifactMeta;
}

/**
 * renderedHtml 캐시 사용 가능 여부 (존재 검사만).
 * 해시 일치는 클라이언트에서 별도로 검증하며, 실패하면 렌더러 폴백으로 이어진다 (ADR 0008).
 * spec이 비어 있으면(문서 손상) 캐시 판정에서 제외한다 — 빈 문자열의 해시면
 * verifySpecHash('')가 우연히 일치해 검증 없는 renderedHtml이 서빙될 수 있다 (PR #97 review).
 */
export function canUseRenderedCache(a: {
  kind?: string;
  spec?: string;
  renderedHtml?: string;
  specHash?: string;
}): boolean {
  return (
    a.kind === 'spec' &&
    typeof a.spec === 'string' &&
    a.spec.length > 0 &&
    typeof a.renderedHtml === 'string' &&
    a.renderedHtml.length > 0 &&
    typeof a.specHash === 'string' &&
    a.specHash.length > 0
  );
}

/** 검증 결과를 그 결과가 났던 아티팩트 신원(id + specHash)과 함께 묶어 보관한다 (PR #97 review) */
export interface CacheCheck {
  /** 검증 판정이 속한 아티팩트 id (slug) */
  id: string;
  /** 검증 판정이 속한 specHash */
  specHash: string;
  /** 해시 일치 여부 */
  ok: boolean;
}

/**
 * renderedHtml 캐시 판정 해석 (ADR 0008).
 * - 'none': 캐시 불가 (렌더러 경로)
 * - 'pending': 캐시 후보이나 현재 아티팩트에 대한 판정 없음 (스피너; 렌더러 분기도 마운트 금지)
 * - 'valid' | 'invalid': 현재 아티팩트에 대한 해시 검증 판정
 *
 * 판정은 같은 id + specHash로 생성된 것만 신뢰한다. 클라이언트 내비게이션으로
 * 아티팩트가 교체되면 이전 판정은 무시되고('pending') 새 검증이 돌 때까지
 * 미검증 renderedHtml이 서빙되는 구간이 사라진다 (PR #97 review 차단 항목).
 */
export function resolveCacheVerdict(
  artifact: Pick<Artifact, 'id' | 'kind' | 'spec' | 'renderedHtml' | 'specHash'> | null,
  check: CacheCheck | null
): 'none' | 'pending' | 'valid' | 'invalid' {
  if (!artifact || !canUseRenderedCache(artifact)) return 'none';
  if (check && check.id === artifact.id && check.specHash === artifact.specHash) {
    return check.ok ? 'valid' : 'invalid';
  }
  return 'pending';
}

export function generateSlug(length = 8): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let slug = '';
  for (let i = 0; i < length; i++) {
    slug += chars[Math.floor(Math.random() * chars.length)];
  }
  return slug;
}