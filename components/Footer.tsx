import Link from './Link';
import siteMetadata from '@/data/siteMetadata';
import SocialIcon from '@/components/social-icons';
import { getAuthorBySlug } from '@/lib/firestore';

export default async function Footer() {
  const authorData = await getAuthorBySlug('default');

  const email = authorData?.email || siteMetadata.email;
  const github = authorData?.github || siteMetadata.github;
  const twitter = authorData?.twitter || siteMetadata.twitter;
  const linkedin = authorData?.linkedin || siteMetadata.linkedin;
  const facebook = authorData?.facebook || siteMetadata.facebook;
  const youtube = authorData?.youtube || siteMetadata.youtube;
  const mastodon = authorData?.mastodon || siteMetadata.mastodon;
  const threads = authorData?.threads || siteMetadata.threads;
  const instagram = authorData?.instagram || siteMetadata.instagram;

  const authorName = authorData?.name || siteMetadata.author;
  const title = authorData?.blogTitle || siteMetadata.title;
  const visibleSocials = authorData?.visibleSocials;
  const show = (kind: string) =>
    !visibleSocials || visibleSocials.length === 0 || visibleSocials.includes(kind);

  return (
    <footer>
      <div className="mt-section flex flex-col items-center gap-sm">
        <div className="flex max-w-full flex-wrap justify-center gap-x-md gap-y-sm">
          {show('email') && (
            <SocialIcon kind="mail" href={email ? `mailto:${email}` : undefined} size={6} />
          )}
          {show('github') && github && <SocialIcon kind="github" href={github} size={6} />}
          {show('linkedin') && linkedin && <SocialIcon kind="linkedin" href={linkedin} size={6} />}
          {show('twitter') && twitter && <SocialIcon kind="x" href={twitter} size={6} />}
          {show('facebook') && facebook && <SocialIcon kind="facebook" href={facebook} size={6} />}
          {show('youtube') && youtube && <SocialIcon kind="youtube" href={youtube} size={6} />}
          {show('mastodon') && mastodon && <SocialIcon kind="mastodon" href={mastodon} size={6} />}
          {show('threads') && threads && <SocialIcon kind="threads" href={threads} size={6} />}
          {show('instagram') && instagram && <SocialIcon kind="instagram" href={instagram} size={6} />}
        </div>
        <div className="mb-xs max-w-full text-center text-sm leading-6 text-gray-500 dark:text-gray-400">
          <span>{authorName}</span>
          <span>{` • `}</span>
          <span>{`© ${new Date().getFullYear()}`}</span>
          <span>{` • `}</span>
          <Link href="/">{title}</Link>
          <span>{` • `}</span>
          <Link href="/architecture">Architecture</Link>
        </div>
      </div>
    </footer>
  );
}
