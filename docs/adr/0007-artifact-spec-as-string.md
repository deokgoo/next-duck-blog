# ADR 0007: 아티팩트 spec은 문자열로 저장하고 파싱은 클라이언트가 수행

- **상태**: 승인됨 (Accepted)
- **날짜**: 2026-12-07
- **결정자**: Deokgoo Kim

---

## 1. 배경 및 문제점 (Context)

ADR 0003에서 아티팩트 본문을 json-render spec(JSON)으로 저장하기로 했다. 저장 방식을 두 가지로 검토할 수 있었다:

1. **구조화 저장**: spec을 Firestore 문서의 중첩 객체(Map)로 저장 — Firestore가 내부 구조를 알고 쿼리·부분 읽기 가능
2. **문자열 저장**: `JSON.stringify`한 spec을 `spec` 필드(문자열)로 저장 — Firestore는 불투명한 문자열로만 취급

spec 아티팩트가 처음부터 여러 개 발행되었고 카탈로그(17개 컴포넌트)가 계속 확장되고 있어, spec 스키마는 앞으로도 바뀔 가능성이 높다.

---

## 2. 결정 사항 (Decision)

**spec은 문자열로 저장한다.** Firestore `artifacts/{slug}` 문서는 다음 필드를 갖는다:

- `id` (slug), `title`, `summary`, `kind` ('spec' | 'html', 미지정 = html)
- `spec`: JSON.stringify한 spec 문자열 (`html` 필드와 공존 가능)
- `visibility` ('public' | 'private'), `createdAt` / `updatedAt` (epoch ms)

파싱과 검증은 전부 클라이언트가 수행한다: fetch → `JSON.parse` → Renderer가 root부터 elements 그래프를 순회 → registry 조회 → zod로 props 검증 → React 렌더.

부수 규칙:

- **목록 조회는 `toMeta()`**: 목록에서는 `html`/`spec` 등 무거운 필드를 제거한 메타만 사용한다. 본문이 필요한 경우에만 문서를 통째로 읽는다.
- **버전 이력은 로컬**: `~/artifacts/{slug}/`(index.html + versions/ + meta.json)에 유지하고 Firestore에는 최신본만 저장한다 (ADR 0004).

---

## 3. 검토한 대안 (Considered Options)

- **구조화 저장 (spec을 Map으로)**: 기각.
  - 카탈로그 스키마가 바뀌면 기존 문서의 중첩 구조와 충돌하거나 조용히 낡은 스키마로 남는다. 문자열이면 Firestore가 구조를 모르므로 스키마 변경의 위험이 원천적으로 없다.
  - spec을 서버에서 쿼리할 유스케이스는 없다(조회는 slug 단위 단일 문서). 구조화의 이점이 사용할 수 있는 곳에 없다.
  - 검증은 이미 zod가 클라이언트에서 한다 — 서버 측 구조 인지가 중복이다.

---

## 4. 결과 및 기대 효과 (Consequences)

- 카탈로그/props 스키마를 자유롭게 변경할 수 있고, 기존 문서는 항상 "그 당시의 문자열"로 보존된다. 프레임워크(json-render) 교체 시에도 데이터는 불투명 문자열로 그대로 이전 가능하다.
- 리스크: spec 내부 구조로 서버 측 필터·부분 읽기가 불가능하다. 현재 이 기능이 필요 없는 한계다.
- 목록 응답 경량이 `toMeta()`로 보장되므로 페이지 성능에는 영향이 없다.