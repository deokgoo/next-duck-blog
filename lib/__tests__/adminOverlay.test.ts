import { describe, it, expect } from 'vitest';
import {
  buildPostMetaState,
  diffPostMeta,
  diffSettings,
  effectivePostStatus,
  parsePostContext,
  parseTagsText,
} from '@/lib/adminOverlay';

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

describe('diffPostMeta (pinned dirty 판정)', () => {
  it('pinned 없는 원본 + form false는 dirty에 포함하지 않는다', () => {
    const { original, form } = buildPostMetaState({ title: 'legacy', draft: false });
    expect(original.pinned).toBeUndefined();
    expect(form.pinned).toBe(false);
    expect(diffPostMeta(original, form)).toEqual({});
  });

  it('pinned 없는 원본에서 form true로 바꾸면 dirty에 pinned:true가 포함된다', () => {
    const { original, form } = buildPostMetaState({ title: 'legacy', draft: false });
    expect(diffPostMeta(original, { ...form, pinned: true })).toEqual({ pinned: true });
  });

  it('원본이 이미 pin인 글은 건드리지 않으면 dirty가 없다', () => {
    const { original, form } = buildPostMetaState({
      title: 't',
      status: 'published',
      pinned: true,
    });
    expect(original.pinned).toBe(true);
    expect(form.pinned).toBe(true);
    expect(diffPostMeta(original, form)).toEqual({});
  });

  it('pin 해제는 pinned:false로 전송한다', () => {
    const { original, form } = buildPostMetaState({
      title: 't',
      status: 'published',
      pinned: true,
    });
    expect(diffPostMeta(original, { ...form, pinned: false })).toEqual({ pinned: false });
  });

  it('pinned가 boolean이 아닌 원본은 undefined로 취급해 form false와 dirty가 없다', () => {
    const { original, form } = buildPostMetaState({ title: 't', pinned: 'yes' });
    expect(original.pinned).toBeUndefined();
    expect(form.pinned).toBe(false);
    expect(diffPostMeta(original, form)).toEqual({});
  });
});

describe('parsePostContext (B4)', () => {
  it('기본/로케일/다중 세그먼트 slug를 파싱한다', () => {
    expect(parsePostContext('/blog/dev/hello')).toEqual({
      slug: 'hello',
      category: 'dev',
      locale: 'ko',
    });
    expect(parsePostContext('/en/blog/dev/hello/')).toEqual({
      slug: 'hello',
      category: 'dev',
      locale: 'en',
    });
    expect(parsePostContext('/jp/blog/travel/a/b/c')).toEqual({
      slug: 'a/b/c',
      category: 'travel',
      locale: 'jp',
    });
  });

  it('잘못된 % 인코딩에서 던지지 않고 null을 반환한다', () => {
    expect(parsePostContext('/blog/dev/100%')).toBeNull();
    expect(parsePostContext('/blog/dev/%E0%A4%A')).toBeNull();
  });

  it('%2F 인코딩된 슬래그를 디코딩해 조회 slug와 맞춘다', () => {
    expect(parsePostContext('/blog/dev/a%2Fb')?.slug).toBe('a/b');
    expect(parsePostContext('/blog/dev/%ED%95%9C%EA%B8%80')?.slug).toBe('한글');
  });

  it('포스트 페이지가 아니면 null', () => {
    expect(parsePostContext('/blog')).toBeNull();
    expect(parsePostContext('/blog/dev')).toBeNull();
    expect(parsePostContext('/blog/dev/')).toBeNull();
    expect(parsePostContext('/admin')).toBeNull();
    expect(parsePostContext('/')).toBeNull();
    expect(parsePostContext('/blog/dev/hello//')).toBeNull();
  });
});

describe('parseTagsText / diffSettings (B3)', () => {
  it('태그 원문을 저장 시점에 파싱한다', () => {
    expect(parseTagsText('a, b ,c,')).toEqual(['a', 'b', 'c']);
    expect(parseTagsText('')).toEqual([]);
    expect(parseTagsText(' , ')).toEqual([]);
  });

  it('설정은 바꾼 필드만 전송한다', () => {
    const original = {
      blogTitle: 't',
      blogDescription: 'd',
      siteLogo: '/logo.png',
      favicon: '/favicon.ico',
      socialBanner: '/og.png',
    };
    expect(diffSettings(original, { ...original })).toEqual({});
    expect(diffSettings(original, { ...original, blogTitle: 'new' })).toEqual({
      blogTitle: 'new',
    });
  });
});
