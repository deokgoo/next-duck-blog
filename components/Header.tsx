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
    <header className="flex items-center justify-between gap-8 py-6 sm:py-xxxl">
      <div>
        <Link href="/" aria-label={typeof headerTitle === 'string' ? headerTitle : 'Blog'}>
          <LogoLoginTrigger>
            {/* 로고 아트워크는 viewBox 여백 때문에 박스의 71%만 차지한다.
                24px 박스 = D 높이 17px로 워드마크 대문자 높이와 무게가 맞는다.
                -translate-y-px: D 무게 중심이 아래라 광학적으로 1px 올린다. */}
            <div className="mr-0.5 -translate-y-px">
              {customLogo ? (
                <img src={customLogo} alt="Logo" className="h-6 w-auto object-contain" />
              ) : (
                <Logo className="h-6 w-6" aria-hidden="true" />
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
      <div className="flex items-center space-x-md leading-5 xl:space-x-lg">
        <DropdownProvider>
          <NavLinks />
          <SearchButton />
          {/* xl 아래에서는 언어·테마 토글을 햄버거 메뉴 안으로 넣는다 (MobileNav).
              컨테이너가 xl 전까지 768px라 그 아래 폭에서는 메뉴가 들어가지 않는다. */}
          <div className="hidden xl:block">
            <LanguageSwitch />
          </div>
          <div className="hidden xl:block">
            <ThemeSwitch />
          </div>
          <MobileNav />
        </DropdownProvider>
      </div>
    </header>
  );
};

export default Header;
