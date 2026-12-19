import 'css/prism.css';
import 'katex/dist/katex.css';

import { components } from '@/components/MDXComponents';
import AboutLanguageTabs from '@/components/AboutLanguageTabs';
import { MDXRemote } from 'next-mdx-remote/rsc';
import AuthorLayout from '@/layouts/AuthorLayout';
import { Authors, allAuthors } from '@/lib/types';
import siteMetadata from '@/data/siteMetadata';
import { readFile } from 'fs/promises';
import path from 'path';
import matter from 'gray-matter';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkSmartypants from 'remark-smartypants';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeKatex from 'rehype-katex';
import rehypePrismPlus from 'rehype-prism-plus';

async function readAuthorMdx(fileName: string) {
  const filePath = path.join(process.cwd(), 'data/authors', fileName);
  const raw = await readFile(filePath, 'utf-8');
  const { data, content: mdxContent } = matter(raw);
  return {
    author: {
      slug: 'default',
      name: data.name || siteMetadata.author,
      avatar: data.avatar || siteMetadata.image,
      occupation: data.occupation,
      company: data.company,
      email: data.email,
      twitter: data.twitter,
      linkedin: data.linkedin,
      github: data.github,
      visibleSocials: data.visibleSocials,
      layout: 'AuthorLayout',
      body: { code: '' },
    } as Authors,
    content: mdxContent,
  };
}

export async function AboutPage({ mdxFilename }: { mdxFilename: string }) {
  // Read local MDX file, falling back to the Korean original when missing
  let author: Authors;
  let content = '';

  try {
    try {
      ({ author, content } = await readAuthorMdx(mdxFilename));
    } catch {
      ({ author, content } = await readAuthorMdx('default.mdx'));
    }
  } catch {
    // Fallback to Firestore / static
    const fallback = allAuthors.find((a) => a.slug === 'default') || allAuthors[0];
    author = fallback;
    content = '';
  }

  return (
    <AuthorLayout content={author as any}>
      <AboutLanguageTabs />
      {content && (
        <MDXRemote
          source={content}
          components={components}
          options={{
            mdxOptions: {
              remarkPlugins: [remarkGfm, remarkMath, [remarkSmartypants, { dashes: false }]],
              rehypePlugins: [
                rehypeSlug,
                rehypeAutolinkHeadings,
                rehypeKatex,
                [rehypePrismPlus, { ignoreMissing: true }],
              ],
            },
          }}
        />
      )}
    </AuthorLayout>
  );
}