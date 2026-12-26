import siteMetadata from '@/data/siteMetadata';
import Logo from '@/data/logo.svg';
import Link from './Link';
import MobileNav from './MobileNav';
import ThemeSwitch from './ThemeSwitch';
import LanguageSwitch from './LanguageSwitch';
import SearchButton from './SearchButton';
import NavLinks from './NavLinks';
import { getAuthorBySlug } from '@/lib/firestore';
import { DropdownProvider } from './DropdownContext';

const Header = async () => {
  const authorData = await getAuthorBySlug('default');
  const headerTitle = authorData?.blogTitle || siteMetadata.headerTitle;
  const customLogo =
    typeof authorData?.siteLogo === 'string' ? authorData.siteLogo : null;

  return (
    <header className="flex items-center justify-between py-xxxl">
      <div>
        <Link href="/" aria-label={typeof headerTitle === 'string' ? headerTitle : 'Blog'}>
          <div className="flex items-center justify-between">
            <div className="mr-3">
              {customLogo ? (
                <img src={customLogo} alt="Logo" className="h-8 w-auto object-contain" />
              ) : (
                <Logo className="h-8 w-8" aria-hidden="true" />
              )}
            </div>
            {typeof headerTitle === 'string' ? (
              <div className="h-6 text-2xl font-semibold sm:block">{headerTitle}</div>
            ) : (
              headerTitle
            )}
          </div>
        </Link>
      </div>
      <div className="flex items-center space-x-md leading-5 sm:space-x-xl">
        <DropdownProvider>
          <NavLinks />
          <SearchButton />
          <LanguageSwitch />
          <ThemeSwitch />
          <MobileNav />
        </DropdownProvider>
      </div>
    </header>
  );
};

export default Header;
