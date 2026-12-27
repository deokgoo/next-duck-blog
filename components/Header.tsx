import siteMetadata from '@/data/siteMetadata';
import Logo from '@/data/logo.svg';
import Link from './Link';
import LogoLoginTrigger from './LogoLoginTrigger';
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
    <header className="flex items-center justify-between py-6 sm:py-xxxl">
      <div>
        <Link href="/" aria-label={typeof headerTitle === 'string' ? headerTitle : 'Blog'}>
          <LogoLoginTrigger>
            <div className="mr-2.5">
              {customLogo ? (
                <img src={customLogo} alt="Logo" className="h-7 w-auto object-contain sm:h-8" />
              ) : (
                <Logo className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true" />
              )}
            </div>
            {/* 워드마크는 도메인 그대로. blogTitle("duck blog | 기술 블로그")은
                문서 제목용 문자열이라 헤더에서는 쓰지 않는다. */}
            <div className="whitespace-nowrap font-mono text-[19px] font-bold tracking-tight text-gray-900 dark:text-gray-100 sm:text-xl">
              duckblog<span className="text-[#F5A623]">.</span>dev
            </div>
          </LogoLoginTrigger>
        </Link>
      </div>
      <div className="flex items-center space-x-md leading-5 sm:space-x-xl">
        <DropdownProvider>
          <NavLinks />
          <SearchButton />
          {/* 모바일에서는 언어·테마 토글을 햄버거 메뉴 안으로 넣는다 (MobileNav) */}
          <div className="hidden sm:block">
            <LanguageSwitch />
          </div>
          <div className="hidden sm:block">
            <ThemeSwitch />
          </div>
          <MobileNav />
        </DropdownProvider>
      </div>
    </header>
  );
};

export default Header;
