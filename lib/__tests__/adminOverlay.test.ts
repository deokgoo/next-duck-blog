import { describe, it, expect } from 'vitest';
import { buildPostMetaState, diffPostMeta, effectivePostStatus } from '@/lib/adminOverlay';

describe('effectivePostStatus', () => {
  it('status가 있으면 그대로 쓴다', () => {
    expect(effectivePostStatus({ status: 'ai-polishing', draft: false })).toBe('ai-polishing');
  });
  it('status 없는 레거시 글은 draft 필드로 판정한다', () => {
    expect(effectivePostStatus({ draft: false })).toBe('published');
    expect(effectivePostStatus({})).toBe('published');
    expect(effectivePostStatus({ draft: true })).toBe('draft');
    expect(effectivePostStatus({ draft: 'true' })).toBe('draft');
  });
});

describe('diffPostMeta (B1: 레거시 포스트 덮어씀 방지)', () => {
  it('status 없는 published 글에서 레이아웃만 바꾸면 status를 전송하지 않는다', () => {
    const { original, form } = buildPostMetaState({
      title: 'legacy',
      draft: false,
      layout: 'PostLayout',
      category: 'dev',
      tags: ['a'],
    });
    expect(form.status).toBe('published'); // 유효 상태 표시
    const dirty = diffPostMeta(original, { ...form, layout: 'PostBanner' });
    expect(dirty).toEqual({ layout: 'PostBanner' });
  });

  it('상태 셀렉트를 실제로 바꾼 경우에만 status를 전송한다', () => {
    const { original, form } = buildPostMetaState({ title: 'legacy', draft: false });
    expect(diffPostMeta(original, form)).toEqual({});
    expect(diffPostMeta(original, { ...form, status: 'draft' })).toEqual({ status: 'draft' });
  });

  it('category/layout/tags가 없던 글은 건드리지 않으면 전송하지 않는다', () => {
    const { original, form } = buildPostMetaState({ title: 'legacy', draft: true });
    expect(form.layout).toBe('PostLayout');
    expect(form.category).toBe('');
    expect(diffPostMeta(original, form)).toEqual({});
    // 명시적으로 입력하면 전송한다
    expect(diffPostMeta(original, { ...form, category: 'ai' })).toEqual({ category: 'ai' });
    expect(diffPostMeta(original, { ...form, tags: ['x'] })).toEqual({ tags: ['x'] });
    expect(diffPostMeta(original, { ...form, layout: 'PostSimple' })).toEqual({
      layout: 'PostSimple',
    });
  });

  it('tags가 배열이 아닌 원본은 빈 배열로 덮어쓰지 않는다', () => {
    const { original, form } = buildPostMetaState({
      title: 't',
      status: 'published',
      tags: 'oops',
    });
    expect(diffPostMeta(original, form)).toEqual({});
  });

  it('기존 값과 같으면 dirty가 아니다', () => {
    const { original, form } = buildPostMetaState({
      title: 't',
      status: 'published',
      layout: 'PostModern',
      category: 'dev',
      tags: ['a', 'b'],
    });
    expect(diffPostMeta(original, { ...form, tags: ['a', 'b'] })).toEqual({});
    expect(diffPostMeta(original, { ...form, tags: ['a'] })).toEqual({ tags: ['a'] });
  });
});
