'use client'

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import mermaid from 'mermaid'

interface MermaidProps {
  chart: string
}

export default function Mermaid({ chart }: MermaidProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [isClient, setIsClient] = useState(false)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    setIsClient(true)
  }, [])

  useEffect(() => {
    if (isClient && resolvedTheme && ref.current) {
      mermaid.initialize({
        // 다크 모드에서는 mermaid 'dark' 테마로 렌더링해야 텍스트가 보이는
        // (default 테마는 어두운 글자색이라 다크 배경에서 거의 안 보임)
        theme: resolvedTheme === 'dark' ? 'dark' : 'default',
        themeVariables:
          resolvedTheme === 'dark'
            ? {
                background: 'transparent',
                // dark 테마 기본 signalText가 어두워 메시지 라벨이 묻힘
                signalText: '#e5e7eb',
                signalColor: '#9ca3af',
                lineColor: '#9ca3af',
              }
            : { background: 'transparent' },
        securityLevel: 'loose',
        maxTextSize: 1000000,
        // 기본값 startOnLoad:true는 window load 시 .mermaid 요소의 innerHTML을
        // 차트 텍스트로 재파싱해 이미 렌더된 SVG를 "Syntax error"로 덮어쓴다.
        startOnLoad: false,
      })

      const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`

      mermaid.render(id, chart).then(({ svg }) => {
        if (ref.current) {
          ref.current.innerHTML = svg
        }
      })
    }
  }, [chart, isClient, resolvedTheme])

  if (!isClient) {
    return null
  }

  return (
    <div className="my-6 flex justify-center">
      <div ref={ref} className="mermaid" />
    </div>
  )
}
