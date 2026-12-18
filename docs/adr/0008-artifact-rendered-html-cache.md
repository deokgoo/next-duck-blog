# ADR 0008: 아티팩트 spec 원본 유지 + 발행 시점 정적 HTML 캐시(renderedHtml)

- **상태**: 승인됨 (Accepted)
- **날짜**: 2026-12-18
- **결정자**: Deokgoo Kim

---

## 1. 배경 및 문제점 (Context)

ADR 0003/0007에서 아티팩트 본문은 json-render spec(JSON 문자열)으로 저장하고, 뷰어가 클라이언트에서 `ArtifactSpecRenderer`를 지연 로드해 렌더링하는 구조다. artifact-renderer 0.2.0은 정적 렌더링을 기본 모드로 도입했다 — spec을 완전히 정적 HTML(약 수십 KB, React 번들 없음)으로 빌드할 수 있고, `--bundle`(약 1MB)은 인터랙티브 모드다.

정적 빌드가 가능해지자 뷰어 경로에 선택지가 생겼다:

1. 매 조회 시 클라이언트 렌더러(번들)를 로드해 spec을 다시 렌더링 (현행)
2. 발행 시점에 정적 HTML을 만들어 저장하고, 조회 시 그 HTML을 그대로 서빙
3. 블로그 서버(Next.js)에서 spec을 렌더링해 HTML을 서빙

현행 방식의 비용: spec 아티팩트 하나를 보는 데 렌더러 청크(수백 KB급)가 매번 로드된다. 정적 출력은 이미 완성되어 있으므로 조회 시점의 렌더링 행위는 중복이다.

---

## 2. 결정 사항 (Decision)

**원본은 spec으로 유지하고, renderedHtml은 발행 시점 캐시다.**

- Firestore `artifacts/{slug}` 문서에 optional 필드를 추가한다:
  - `renderedHtml`: 발행 시점 artifact-build가 만든 완성 HTML
  - `specHash`: spec 문자열의 SHA-256 hex — 캐시 무효화 판정용
  - `rendererVersion`: 생성한 렌더러 버전
  - `renderedAt`: 생성 시각 (epoch ms)
- **블로그 런타임(Next.js)에서 spec을 렌더링하지 않는다.**
- 뷰어 분기: `kind=spec` + `renderedHtml` 존재 + `specHash`가 현재 spec과 일치하면 클라이언트 렌더러를 로드하지 않고 sandbox iframe srcDoc으로 renderedHtml을 서빙한다. 해시가 불일치하거나 없으면 기존 `ArtifactSpecRenderer` 경로로 폴백한다.
- 무효화 규칙: spec이 바뀌고 renderedHtml이 함께 오지 않으면 캐시를 무효화(null)한다. 낡은 캐시가 서빙되는 상태를 만들지 않는다.
- 크기 상한: `spec + renderedHtml` 합산 900,000 bytes 초과 시 거부한다. Firestore 문서 한도 1MiB 여유 값이며, 상한 초과는 번들 모드 산출물(약 1MB)을 잘못 올린 신호로 취급한다. **번들 모드 HTML은 renderedHtml에 넣지 않는다** — 인터랙티브 아티팩트는 spec 원본 + 클라이언트 렌더러로 동작한다.
- `toMeta()`는 `renderedHtml`도 목록에서 제거한다.
- 해시 검증은 뷰어(클라이언트)에서 Web Crypto로 수행하며, 검증 실패는 화면 오류가 아니라 폴백으로 이어진다.

부수 규칙:

- 정적 HTML은 자체 스타일로 동작하므로 **블로그 다크모드 토글과 동기화되지 않는다** (postMessage 등 동기화는 범위 밖).
- 렌더러 디자인/버전 변경 시 `scripts/artifact-backfill-rendered.mjs`로 재렌더링 백필이 가능하다.
- 마이그레이션을 강제하지 않는다. 새 필드는 전부 optional이고 기존 문서는 폴백으로 동작한다.

---

## 3. 검토한 대안 (Considered Options)

- **Next.js 서버 렌더링/ISR로 ArtifactSpecRenderer 실행**: 기각.
  - ssr을 켜도 클라이언트 번들은 그대로 실린다 (정적 출력의 이점이 사라짐).
  - private 아티팩트의 인증과 ISR 캐시 키·무효화가 얽힌다.
  - 렌더링 책임이 블로그 런타임에 남는다.
- **spec 폐기하고 HTML만 저장**: 기각.
  - spec 수정 시 원본을 상실한다. ADR 0007의 "문자열로 보존된 원본" 정책과 충돌한다.
- **조회 시점 렌더링 유지 (renderedHtml 도입 안 함)**: 기각.
  - 매 조회마다 렌더러 번들 로드 — 정적 출력이 이미 존재하는 상황에서 중복 행위다.
  - 렌더링 책임이 계속 블로그/클라이언트에 남는다.

---

## 4. 결과 및 기대 효과 (Consequences)

- 캐시 히트 시 뷰어 초기 로딩에서 렌더러 번들이 제거된다 (iframe srcDoc만).
- Firestore 저장량 증가: spec + 수십 KB HTML. 합산 900KB 상한으로 제어한다.
- 다크모드 비동기화: 정적 HTML은 블로그 토글과 동기화되지 않는다 (알려진 한계).
- 렌더러 디자인 변경 시 백필 스크립트로 전체 재렌더링 가능 — 해시 불일치 판정으로 대상 선별이 멱등하다.
- 레거시 문서(캐시 없음)와 상태 의존($bindState 등) 아티팩트는 기존 클라이언트 렌더러 경로로 그대로 동작한다.