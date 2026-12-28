---
version: 2.0
name: Project Design System
description: Vercel Minimal (ink / line / accent) 기반 디자인 시스템 — tailwind.config.js 기준
---

# Design System

> 이 문서는 `tailwind.config.js`와 실제 컴포넌트 사용을 기준으로 작성했다.
> 토큰 사용 규칙(커스텀 토큰 vs Tailwind 기본값)은 `.kiro/steering/design-tokens.md`를 따른다.
> 이 문서와 코드가 다르면 코드가 기준이다.

## Overview

Vercel Minimal: 화이트(다크는 블랙) 캔버스, `shadow-as-border`(1px 링)로 구분선을 만들고,
그림자는 절제해서 쓴다. 액센트는 Vercel 블루 `#0a72ef` 하나만, 태그/CTA/링크에만 쓴다.

**핵심 원칙**

- Primary는 emerald가 아니다. `primary` 팔레트는 Vercel 블루 계열로 교체됐다 (`tailwind.config.js` 주석 참조). emerald는 상태 점(`bg-emerald-500`) 같은 Tailwind 기본 색으로만 남아 있다.
- 텍스트는 `ink` 토큰, 구분선은 `line`/`v-border` 토큰으로 통일한다. gray 팔레트는 폼·어드민 등 Tailwind 기본 유틸 쪽에서 쓴다.
- Pretendard(본문) + Space Grotesk(디스플레이, h1/h2) + Fira Code(코드) 3단 폰트 체계. `app/_root-shell.tsx`의 `next/font` 변수로 주입된다.
- 4px 기반 spacing, heading 전용 커스텀 폰트 사이즈, 기본 본문은 Tailwind 기본 사이즈를 쓴다.
- `darkMode: 'class'` — 다크 모드는 클래스 기반이다.

## Colors

### Primary (Vercel 블루)

| Token | Value | Use |
|---|---|---|
| `primary.50` | `#eff6ff` | 연한 배경 |
| `primary.100` | `#dbeafe` | 배지 배경 |
| `primary.200` | `#bfdbfe` | 보조 배경 |
| `primary.300` | `#93c5fd` | 보조 액센트 |
| `primary.400` | `#60a5fa` | 다크 모드 링크·호버 |
| `primary.500` | `#0a72ef` | 기본 링크, CTA, 마커 |
| `primary.600` | `#0857c9` | 호버 상태 |
| `primary.700` | `#0646a3` | 활성 상태 |
| `primary.800` | `#053a88` | 깊은 강조 |
| `primary.900` | `#042e6e` | 최대 강조 |

### Vercel Minimal 토큰

| Token | Value | Use |
|---|---|---|
| `ink` | `#171717` | 메인 텍스트 |
| `ink.2` | `#666666` | 보조 텍스트 |
| `ink.3` / `ink.4` | `#767676` | 약한 텍스트 (3·4는 같은 값) |
| `line` | `rgba(0,0,0,0.08)` | 구분선 |
| `line.2` | `rgba(0,0,0,0.14)` | 강조 구분선 |
| `accent` | `#0a72ef` | 메인 액센트 (= `primary.500`) |
| `accent.2` | `#d93025` | 보조 액센트 (빨강) |
| `accent.3` | `#de1d8d` | 보조 액센트 (분홍) |

다크 모드 배경은 `#000000`, 텍스트는 gray 계열(`gray.100` 등)을 쓴다 (`typography.invert` 참조).

### Neutral

`gray`는 Tailwind 기본 팔레트(`tailwindcss/colors`)를 그대로 쓴다. 페이지 배경은 `bg-white` / `dark:bg-black` 또는 gray 유틸을 쓴다.

### Semantic (주의)

- 성공/확인: `primary.500` 또는 `bg-emerald-500` 상태 점
- 경고: `amber.500`, 에러: `red.500`, 정보: `primary.500`
- 타이포그래피 플러그인(포스트 본문)에서는 `blockquote` 배경에 `rgba(16, 185, 129, 0.05)`(emerald tint)가 남아 있다. 새 코드에서 이 값을 베끼지 말 것.

## Typography

### Font Family

| Role | Font | Fallback | Use |
|---|---|---|---|
| 본문 (sans) | Pretendard Variable | Inter, system-ui, sans-serif | 본문 텍스트, UI 요소 |
| 디스플레이 (display) | Space Grotesk | Pretendard, sans-serif | h1, h2 헤드라인, 히어로 |
| 코드 (mono) | Fira Code Variable | ui-monospace, SFMono-Regular, monospace | 코드 블록, 인라인 코드 |

`fontFamily` 매핑은 `tailwind.config.js`의 `var(--font-pretendard)` / `var(--font-space-grotesk)` / `var(--font-fira-code)`를 쓴다.

### Typography Scale (커스텀)

`tailwind.config.js`의 `fontSize`에 정의된 토큰만 존재한다. 본문용 `body-md`, `subtitle`, `caption` 같은 토큰은 없다 — 본문은 `text-sm` / `text-base` / `text-lg` 등 Tailwind 기본값을 쓴다.

| Token | Size | Line Height | Letter Spacing | Use |
|---|---|---|---|---|
| `hero-display` | 80px | 1.05 | -2px | 히어로 메인 타이틀 |
| `display-lg` | 56px | 1.10 | -1px | 대형 섹션 타이틀 |
| `heading-1` | 48px | 1.15 | -0.5px | 페이지 헤드라인 |
| `heading-2` | 36px | 1.20 | -0.5px | 서브섹션 헤드라인 |
| `heading-3` | 28px | 1.25 | 0 | 카드 타이틀 |
| `heading-4` | 22px | 1.30 | 0 | 소제목 |
| `heading-5` | 18px | 1.40 | 0 | FAQ 질문, 작은 제목 |

### Typography 원칙

- 디스플레이 사이즈(80px~48px)에는 음수 letter-spacing 적용 (-2px ~ -0.5px)
- 포스트 본문(`typography` 플러그인)은 h1, h2에 display 폰트 + weight 700 + `tracking-tight`를 적용한다. h3는 weight 600.
- 헤딩은 커스텀 토큰, 본문은 Tailwind 기본 (`.kiro/steering/design-tokens.md` 규칙 4)

## Spacing

4px 기반 커스텀 spacing (`tailwind.config.js`):

| Token | Value | Use |
|---|---|---|
| `xxs` | 4px | 최소 간격 |
| `xs` | 8px | 아이콘-텍스트 간격 |
| `sm` | 12px | 작은 간격 |
| `md` | 16px | 기본 간격 |
| `lg` | 20px | 카드 내부 패딩 (compact) |
| `xl` | 24px | 카드 기본 패딩, 섹션 내 간격 |
| `xxl` | 32px | 카드 큰 패딩, 섹션 간 간격 |
| `xxxl` | 40px | 큰 섹션 간격 |
| `section-sm` | 48px | 작은 섹션 여백 |
| `section` | 64px | 기본 섹션 여백 |
| `section-lg` | 96px | 큰 섹션 여백 |
| `hero` | 120px | 히어로 패딩 |

12px 이상 간격이면 커스텀 토큰, 8px 이하면 Tailwind 숫자(`p-1`, `p-2`, `gap-2`)를 쓴다.

## Rounding

| Token | Value | Use |
|---|---|---|
| `xs` | 4px | 태그 칩, 작은 요소 |
| `sm` | 6px | 배지, 작은 버튼 |
| `md` | 8px | 버튼, 인풋 |
| `lg` | 12px | 카드, 컨테이너, 모달 |
| `xl` | 16px | 큰 패널 |
| `xxl` | 20px | 쇼케이스 요소 |
| `xxxl` | 24px | 대형 피처 카드 |
| `full` | 9999px | 상태 배지, 필 탭, 아바타 |

## Elevation & Depth

두 체계가 공존한다. Vercel Minimal 페이지(홈/목록/포스트)는 `v-*`를, 일반 컴포넌트는 `subtle/card/elevated/modal`을 쓴다.

### Vercel Minimal (shadow-as-border)

| Token | Shadow | Use |
|---|---|---|
| `v-border` | `0 0 0 1px rgba(0,0,0,0.08)` | 카드/박스 테두리 (`shadow-v-border`) |
| `v-card` | `0 0 0 1px rgba(0,0,0,0.08), 0 4px 16px rgba(0,0,0,0.04)` | 카드 (링 + 그림자) |
| `v-border-dark` | `0 0 0 1px rgba(255,255,255,0.14)` | 다크 모드 테두리 |
| `v-card-dark` | `0 0 0 1px rgba(255,255,255,0.14), 0 4px 16px rgba(0,0,0,0.3)` | 다크 모드 카드 |

`v-border`는 `borderColor`에도 같은 이름으로 정의돼 있다 (`border-v-border`, `divide-v-border`). shadow 유틸과 border-color 유틸은 다르다 — 박스 테두리는 `shadow-v-border`, 실제 border/divide 색은 `border-v-border`를 쓴다 (`PROJECT_NOTES.md` §2.2 참조).

### Legacy elevation

| Level | Token | Shadow Value | Use |
|---|---|---|---|
| 0 | `flat` | none | 기본 상태 |
| 1 | `subtle` | `rgba(15, 15, 15, 0.04) 0px 1px 2px 0px` | 호버 상태, 미세한 부양감 |
| 2 | `card` | `rgba(15, 15, 15, 0.08) 0px 4px 12px 0px` | 피처 카드, 드롭다운 |
| 3 | `elevated` | `rgba(15, 15, 15, 0.20) 0px 24px 48px -8px` | 히어로 요소, 강조 카드 |
| 4 | `modal` | `rgba(15, 15, 15, 0.16) 0px 16px 48px -8px` | 모달, 오버레이 |

## Layout

- 컨테이너 최대 너비: `max-w-container` (1280px)
- 커스텀 브레이크포인트: `xs: 480px`만 추가. 나머지는 Tailwind 기본 `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`, `2xl: 1536px`이다.
- 인풋 높이: `h-input` / `min-h-input` (44px)
- 모바일 우선 반응형 설계. 블로그 본문은 가독성을 위해 좁은 너비로 제한한다.

## Components

### Button

- 패딩: `10px 18px` (px-md py-xs)
- Border Radius: `md` (8px)
- Typography: 14px, weight 500
- 최소 높이: 40px

**변형**

- **Primary**: `primary.500` 배경, 흰색 텍스트
- **Secondary**: 투명 배경, 보더 1px `gray-300`
- **Ghost**: 투명 배경, 보더 없음
- **Link**: 텍스트만, 패딩 없음

### Card

- 패딩: 기본 24px (`xl`), 큰 카드 32px (`xxl`)
- Border Radius: `lg` (12px)
- 테두리: `shadow-v-border` / `shadow-v-card` (Vercel Minimal) 또는 `border-gray-200` + `shadow-card`

### Input

- 높이: `h-input` (44px)
- 패딩: 12px 16px
- Border Radius: `md` (8px)
- 보더: 1px `gray-300`, 포커스 시 `primary.500`

### Badge

- 패딩: 4px 10px
- Border Radius: `full` (9999px)
- Typography: 13px, weight 600

## Responsive Behavior

### 모바일 (< 640px)

- 단일 컬럼 레이아웃
- 히어로 타이포그래피 축소
- 카드 패딩 축소 (xxl → xl)
- 네비게이션 햄버거 메뉴 전환

### 태블릿 (640px ~ 1024px)

- 2컬럼 그리드
- 섹션 여백 축소 (section-lg → section)

### 데스크톱 (> 1024px)

- 3~4컬럼 그리드
- 최대 너비 1280px 컨테이너
- 넉넉한 섹션 여백 (section-lg, hero)
