# Artifact 스킬 (OpenCode Agent Skill)

아티팩트(json-render spec) 작성·발행 워크플로를 LLM 에이전트에게 가르치는 스킬.
이 저장소의 아티팩트 시스템(`lib/artifactCatalog.ts`)과 짝을 이룬다. 발행 CLI는 비공개 개인 인프라로 운영된다 (`~/.config/artifact/publish.mjs`).

## 구성

- `SKILL.md` — 스킬 진입점. 워크플로(설계 → spec 작성 → 미리보기 → 발행 → 검증)
- `references/spec-format.md` — spec 포맷 레퍼런스. 18개 컴포넌트 카탈로그, 알려진 함, Mermaid vs Chart 선택 규칙
- `references/design-guidelines.md` — 디자인 토큰 + 발행 전 품질 체크리스트

## 설치

```bash
cp -r skills/artifact ~/.config/opencode/skill/
```

설치 후 OpenCode 세션에서 `artifact` 스킬이 자동 로드된다.

## 유지보수

이 디렉토리가 원본(source of truth)이다. 로컬 `~/.config/opencode/skill/artifact/`에서 수정했다면 여기로 반영하고 커밋할 것.