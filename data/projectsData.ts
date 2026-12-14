interface Project {
  title: string
  description: string
  href?: string
  imgSrc?: string
  icon?: string
  stack?: string[]
}

const projectsData: Project[] = [
  {
    title: 'next-duck-blog',
    description:
      'MDX + Firestore 기반 개인 블로그. Vercel 자동 배포, 다국어(i18n), 자동 OG 이미지 생성.',
    href: 'https://github.com/next-duck-blog',
    icon: '🦆',
    stack: ['Next.js', 'TypeScript', 'Firebase'],
  },
  {
    title: 'artifact-renderer',
    description:
      'AI가 HTML 대신 JSON spec을 쓰게 하는 렌더러. 18개 컴포넌트 카탈로그로 디자인 일관성 보장, strict 스키마 검증으로 AI 출력 오류 차단. Local LLM에서도 동작하며 발행은 옵트인 어댑터로 분리.',
    href: 'https://github.com/deokgoo/artifact-renderer',
    icon: '📐',
    stack: ['React', 'TypeScript', 'Zod'],
  },
  {
    title: 'mlx-dynamic-swapper',
    description:
      'MLX 모델 스왑 프록시. 36GB 메모리에서 코딩 모델(27B)과 컨텍스트 압축 모델(7B)을 0.5초 만에 전환. Hermes Agent와 연동해 100% 로컬 환경에서 작동.',
    href: 'https://github.com/deokgoo/mlx-dynamic-swapper',
    icon: '🔄',
    stack: ['MLX', 'Python'],
  },
  {
    title: 'MLX Local LLM',
    description:
      'Mac에서 돌아가는 OpenAI 호환 로컬 LLM 서버. Hermes Agent에 연동.',
    icon: '⚡',
    stack: ['MLX', 'Python', 'OpenAI API'],
  },
]

export default projectsData
