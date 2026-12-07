# ADR 0005: 아티팩트 summary 필드와 SSR 공유 메타

- **상태**: 승인됨 (Accepted)
- **날짜**: 2026-12-07
- **결정자**: Deokgoo Kim

---

## 1. 배경 및 문제점 (Context)

아티팩트 목록 카드와 공유 링크(메신저, SNS 미리보기)에 아티팩트 내용을 설명할 메타가 없다. Firestore 스키마에 `description` 필드는 있지만 목록 UI와 og 메타에 활용되지 않으며, 생성 시점에 의미 있는 설명이 자동 작성되지 않는다.

---

## 2. 결정 사항 (Decision)

### ① `summary` 필드 추가

- Firestore `artifacts` 문서에 `summary`(문자열|null)를 추가한다.
- 아티팩트 생성 시 스킬이 1~2문장 요약을 자동 작성한다.
- 용도: 목록 카드 표시 + `og:description`.

### ② 아티팩트별 SSR og 메타

`/artifact/{slug}` 페이지에 `og:title`, `og:description`(= summary)을 SSR로 출력한다. `og:image`는 처음엔 제외한다(json-render의 Satori OG 이미지 생성은 나중에 옵션으로 검토).

### ③ 기존 아티팩트는 일회성 백필

2단계 배포 후 기존 아티팩트의 summary를 에이전트가 일회성으로 백필한다(기존 html/spec을 읽고 요약 생성). 목록과 공유 미리보기가 즉시 채워진다.

---

## 3. 결과 및 기대 효과 (Consequences)

- 공유 링크의 미리보기 품질이 확보된다.
- CLI/API에 `--summary` 플래그가 추가된다.