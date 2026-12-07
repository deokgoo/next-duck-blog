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
  /** 목록/og 메타용 한 줄 요약 */
  summary?: string;
  visibility: ArtifactVisibility;
  createdAt: number;
  updatedAt: number;
}

// 목록/인덱스용: html/spec 제외
export type ArtifactMeta = Omit<Artifact, 'html' | 'spec'>;

export const ARTIFACTS_COLLECTION = 'artifacts';

/** kind 정규화: 없으면 html (레거시 손실 없음) */
export function artifactKind(artifact: Pick<Artifact, 'kind'>): ArtifactKind {
  return artifact.kind === 'spec' ? 'spec' : 'html';
}

export function toMeta(doc: { id: string } & Record<string, unknown>): ArtifactMeta {
  const { html: _html, spec: _spec, ...rest } = { ...doc } as unknown as Artifact & { id: string };
  return rest as ArtifactMeta;
}

export function generateSlug(length = 8): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let slug = '';
  for (let i = 0; i < length; i++) {
    slug += chars[Math.floor(Math.random() * chars.length)];
  }
  return slug;
}