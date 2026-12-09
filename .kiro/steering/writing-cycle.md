---
inclusion: manual
---

# 집필 사이클 관리 (Writing Cycle)

> **용도**: 터미널 OpenCode 세션에서 AI 작업(보강·사실확인·리서치)을 하고,
> 그 결과를 집필 상태와 대화 버전으로 기록하는 워크플로.
> 상태·버전의 최종 저장소는 Firestore(`posts/{slug}` + `posts/{slug}/versions`),
> 브라우저(admin)는 결과 열람 전용이다.

## 상태 흐름

```
draft → ai-polishing → human-review → approved → published
```

| 상태 | 의미 | 변경 주체 |
|:---:|---|---|
| `draft` | 초안 (비전시) | CLI 또는 에디터 |
| `ai-polishing` | AI 작업 중 | CLI (OpenCode 세션 시작 시) |
| `human-review` | 사람 검토 대기 | CLI (AI 작업 완료 시) |
| `approved` | 승인됨, 게시 대기 | CLI 또는 에디터 |
| `published` | 전시 중 | **admin UI 전용** (캐시 무효화 + IndexNow 연동) |

- 집필 상태는 모두 비전시이다 (`isPostPublishedAndReady`는 `published`만 통과).
- CLI가 설정할 수 있는 상태: `draft`, `ai-polishing`, `human-review`, `approved`.
  `published`/`deleted`는 admin UI의 상태 토글만 사용한다.
- 에디터에서 저장해도 집필 상태가 `draft`로 되돌가지 않도록 save API가 보존한다.

## CLI 명령 (`scripts/studio.mjs`)

firebase-admin 직접 연결 (`.env.local` 자격증명, `FIREBASE_DATABASE_ID` 지원).
출력은 JSON (stdout)이므로 파이프 처리에 안전하다.

```bash
# 상태 조회/변경
node scripts/studio.mjs list [--status <status>] [--limit <n>]
node scripts/studio.mjs get --slug <slug>
node scripts/studio.mjs set-status --slug <slug> --status <draft|ai-polishing|human-review|approved>

# 대화 버전 기록 (instruction = 사용자 지시 원문, summary = 에이전트 응답 요약)
node scripts/studio.mjs add-version --slug <slug> \
  --instruction "<사용자 지시 원문>" \
  --summary "<에이전트 응답 요약>" \
  [--diff "<변경 내용>" | --diff-file <경로>] [--agent <이름>]

# 버전 열람
node scripts/studio.mjs versions --slug <slug> [--limit <n>]
node scripts/studio.mjs version --slug <slug> --id <versionId>   # diff 포함
```

버전 문서 필드: `{ instruction, summary, diff, agent, createdAt }`
(서브컬렉션 `posts/{slug}/versions`, 자동 ID)

## OpenCode 세션 워크플로

1. **작업 시작**: 사용자가 지시를 주면
   ```bash
   node scripts/studio.mjs set-status --slug <slug> --status ai-polishing
   ```
2. **작업 수행**: 본문 보강·사실확인·리서치. 톤은 `#blog-writing-tone #humanize-korean` 기준.
   Firestore 반영은 기존 스크립트 경로 사용 (`#blog-scripts`: apply → push).
3. **작업 완료**: 지시 원문과 수행 결과를 버전으로 남기고 검토 대기 전환
   ```bash
   node scripts/studio.mjs add-version --slug <slug> \
     --instruction "<사용자가 한 말 그대로>" \
     --summary "<무엇을 어떻게 바꿨는지 2~3문장>" \
     --diff-file <변경 diff 파일>   # 없으면 --diff 생략 가능
   node scripts/studio.mjs set-status --slug <slug> --status human-review
   ```
4. **사람 검토**: admin 에디터의 "집필 이력" 패널에서 타임라인(지시/요약/diff) 확인.
   승인되면 `approved`, 게시는 admin UI에서.

## 규칙

- `instruction`은 요약·각색이 아니라 **사용자의 원문 그대로** 기록한다 (대화 스레드의 근거).
- 한 세션에 여러 번 작업했으면 add-version을 여러 번 호출한다 (버전 1개 = 지시 1개).
- diff는 unified diff 텍스트. 파일 단위로 길어지면 `--diff-file` 사용.
- slug 변경 시 이전 slug의 versions 서브컬렉션은 고아 데이터가 된다 (수용 가능한 엣지 케이스).