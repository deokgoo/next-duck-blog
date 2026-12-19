import { NextRequest, NextResponse } from 'next/server';
import { serialize } from 'next-mdx-remote/serialize';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkSmartypants from 'remark-smartypants';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeKatex from 'rehype-katex';
import rehypePrismPlus from 'rehype-prism-plus';
import { requireAdmin } from '@/lib/auth/serverAuth';

// MDX serialize 연산 비용 상한. 일반 포스트 본문보다 넉넉하게 잡는다.
const MAX_CONTENT_LENGTH = 500_000;

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  try {
    const { content } = await req.json();

    if (typeof content !== 'string' || !content) {
      return NextResponse.json({ error: 'Content is required' }, { status: 400 });
    }

    if (content.length > MAX_CONTENT_LENGTH) {
      return NextResponse.json({ error: 'Content too large' }, { status: 400 });
    }

    const mdxSource = await serialize(content, {
      mdxOptions: {
        remarkPlugins: [remarkGfm, remarkMath, [remarkSmartypants, { dashes: false }]],
        rehypePlugins: [
          rehypeSlug,
          rehypeAutolinkHeadings,
          rehypeKatex,
          [rehypePrismPlus, { ignoreMissing: true }],
        ],
        format: 'mdx',
      },
    });

    return NextResponse.json({ mdxSource });
  } catch (error) {
    console.error('MDX Serialization Error:', error);
    return NextResponse.json({ error: 'Failed to serialize MDX' }, { status: 500 });
  }
}
