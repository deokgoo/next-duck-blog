# ADR 0004: 아티팩트 로컬 버전 관리 워크플로와 스킬 단일 진실

- **상태**: 승인됨 (Accepted)
- **날짜**: 2026-12-07
- **결정자**: Deokgoo Kim

---

## 1. 배경 및 문제점 (Context)

현재 아티팩트 워크플로는 수정할 때마다 Firestore에 즉시 덮어쓰기한다. 이 방식의 문제:

- **버전 기록 부재**: 이전 버전이 사라져 롤백이 불가능하다. 반복 수정 중 의도치 않게 좋은 버전을 덮어쓸 수 있다.
- **미리보기 마찰**: 수정 내용을 확인하려면 발행(또는 API 호출)이 필요해 반복 작업이 느리다.
- **스킬 중복**: artifact 스킬이 전역(`~/.config/opencode/skill/artifact/`)과 프로젝트(`next-duck-blog/.opencode/skill/artifact/`) 두 곳에 존재해 어긋날 위험이 있다.

Firestore 저장 비용을 줄이는 것도 제약이다(버전 히스토리를 Firestore에 두면 문서 크기가 버전 수만큼 늘어난다).

---

## 2. 결정 사항 (Decision)

### ① 로컬 디렉터리 규약 — `~/artifacts/{slug}/`

```
~/artifacts/{slug}/
├── index.html        # 현재본 (spec 아티팩트는 spec.json)
├── versions/
│   ├── v1.html       # 수정 전 스냅샷 누적
│   └── v2.html
└── meta.json         # title, summary, kind, slug, 발행 여부 등 로컬 메타
```

- 반복 수정은 전부 로컬에서 진행하고, Firestore에는 **항상 최신본만** 저장한다.
- update 시 로컬에 현재본을 `versions/`로 스냅샷한 뒤 덮어쓴다. Firestore는 갱신하지 않는다(비용 최소화).

### ② 미리보기는 로컬, 발행은 이르게

- HTML 아티팩트: 로컬 파일을 브라우저 탭으로 열어 확인 후 최종본을 발행.
- spec 아티팩트: `~/artifacts/_preview/` 미리보기 하네스(블로그 렌더러와 동일 registry)로 확인.
- 발행 타이밍은 이르게(링크 확보), 이후 수정 시마다 Firestore를 최신본으로 갱신한다.

### ③ 스킬은 전역본이 단일 진실

- `~/.config/opencode/skill/artifact/`만 유지하고 프로젝트 사본(`next-duck-blog/.opencode/skill/artifact/`)을 삭제한다.
- 아티팩트 요청은 저장소 밖에서도 들어오므로 전역 스킬이 맞다. 전역본에 next-duck-blog 경로(스크립트, 저장소 위치)를 하드코딩한다.

### ④ 발행 전 품질 체크리스트

스킬에 디자인 가이드라인(`references/design-guidelines.md`, 디자인 토큰)과 발행 전 체크리스트를 추가해 생성 품질 편차를 줄인다. 기본 스타일은 중립 모던이며, 사용자가 블로그 톤을 지정하면 그에 맞춘다.

---

## 3. 결과 및 기대 효과 (Consequences)

- 롤백과 반복 수정이 로컬에서 안전하게 가능해진다.
- 버전 히스토리가 로컬에만 존재하므로 Firestore 비용이 버전 수와 무관하게 일정하다.
- 스킬 중복으로 인한 문서 어긋남 위험이 사라진다.
- 미리보기 하네스는 2단계에서 구축한다(1단계는 HTML 로컬 파일 미리보기만).