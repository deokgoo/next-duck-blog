# ADR 0003: 아티팩트 하이브리드 아키텍처 채택 (json-render spec + HTML 탈출구)

- **상태**: 승인됨 (Accepted)
- **날짜**: 2026-12-07
- **결정자**: Deokgoo Kim

---

## 1. 배경 및 문제점 (Context)

아티팩트 시스템(`duckblog.dev/artifact/{slug}`)은 현재 에이전트가 생성한 독립 HTML을 Firestore에 저장하고 sandbox iframe(srcDoc)으로 렌더링한다. 이 방식의 한계:

- **디자인 품질 편차**: 생성 HTML의 품질이 에이전트 역량에 따라 들쭉날쭉하다. 검증 수단이 없고 깨진 HTML을 발행해도 감지하지 못한다.
- **보안 표면**: sandbox iframe에 `allow-popups`/`allow-forms`가 열려 있어 피싱 표면이 남는다.
- **저장 비용**: HTML 전체(CSS/JS 보일러플레이트 포함)가 Firestore에 저장된다.
- **무게**: 스킬이 React UMD + Babel standalone(약 3MB)를 권장해 아티팩트 한 편이 매우 무거워질 수 있다.

Vercel Labs의 json-render는 AI가 JSON spec을 생성하고(컴포넌트 카탈로그로 제약), 렌더러가 네이티브로 렌더링하는 Generative UI 프레임워크다. 임의 코드 실행이 없고 spec JSON만 저장하면 되지만, 임의 JS 로직을 표현하지 못한다.

---

## 2. 결정 사항 (Decision)

### ① 하이브리드 채택 — `kind: 'spec' | 'html'`

- **기본은 spec**: 데모·위젯·대시보드 등 대부분은 json-render spec으로 생성한다. 카탈로그 컴포넌트가 디자인 품질을 보장하고, iframe 없이 네이티브 렌더링하므로 보안 표면이 사라진다.
- **HTML 탈출구 유지**: canvas 게임, 임의 로직 도구 등 카탈로그 밖이 필요한 경우에만 기존 HTML + sandbox iframe 경로를 사용한다.
- 기존 문서는 `kind` 필드가 없으면 `'html'`로 간주한다. **마이그레이션 불필요, 무손실 호환**.

### ② 카탈로그 = 기본 41개 컴포넌트 + 범용 computed 함수 소셋

사칙연산, 포맷터 등 범용 함수를 앱 쪽에 미리 등록해 도구형 아티팩트(계산기·변환기 등)의 커버리지를 확보한다. 함수 등록은 카탈로그 정의 몇 줄이며, 미리보기 하네스와 registry를 함께 유지보수해야 하므로 처음부터 포함한다.

### ③ spec 렌더러는 지연 로딩

아티팩트 뷰어 라우트는 최소 셸(로딩 상태)만 먼저 그리고, spec JSON(수 KB)을 받은 뒤 `@json-render/react` + registry를 dynamic import로 로드한다. 페이지 부담 최소화 원칙에 따른다. (App Router이므로 이 라우트의 JS는 블로그 다른 페이지에 영향이 없다.)

### ④ HTML 탈출구는 vanilla JS/CSS 우선

Babel standalone은 정~~~~히 필요할 때만 사용한다. 스킬에 무게 경고를 명시한다. 대부분은 spec으로 커버되므로 탈출구는 예외적으로 무거운 게 정상이다.

---

## 3. 검토한 대안 (Considered Options)

- **전면 채택 (spec만)**: 기각. 임의 로직이 필요한 아티팩트(게임, 복잡한 도구)를 커버하지 못한다.
- **기각 (HTML만 유지)**: 기각. 디자인 품질 편차와 보안 표면이 근원에서 해결되지 않는다.

---

## 4. 결과 및 기대 효과 (Consequences)

- spec 아티팩트는 카탈로그 제약으로 디자인 품질이 보장되고, 검증된 JSON만 저장되므로 Firestore 비용이 크게 줄어든다.
- iframe이 사라져 피싱 표면이 제거된다.
- 리스크: json-render는 Vercel Labs 단계 프로젝트라 API 변동이 가능하다. spec 저장 포맷은 자체 JSON이므로 프레임워크 교체 시에도 데이터는 보존된다.
- 구현은 2단계(백엔드 일괄 작업)에서 진행하며, 1단계는 현행 HTML 기준 스킬 워크플로 개선이다.