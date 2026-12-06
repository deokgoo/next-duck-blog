export type ArtifactVisibility = 'public' | 'private';

export interface Artifact {
  id: string; // slug (문서 ID)
  title: string;
  description?: string;
  html: string;
  visibility: ArtifactVisibility;
  createdAt: number;
  updatedAt: number;
}

// 목록/인덱스용: html 제외
export type ArtifactMeta = Omit<Artifact, 'html'>;

export const ARTIFACTS_COLLECTION = 'artifacts';

export function toMeta(doc: { id: string } & Record<string, unknown>): ArtifactMeta {
  const { html: _html, ...rest } = { ...doc } as unknown as Artifact & { id: string };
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