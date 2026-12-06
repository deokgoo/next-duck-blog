---
inclusion: manual
---

# 블로그 발행 루틴 (발행 파이프라인)

> **용도**: 한 편의 발행을 "아이디어 → 배포"까지 빠뜨리지 않고 끝내기 위한 단계별 체크리스트.
> 각 단계의 **완료 기준(Gate)** 을 모두 통과해야 다음 단계로.
> 참고 문서: 톤 = `blog-writing-tone.md`, SEO = `seo-current-implementation.md`, 스크립트 = `blog-scripts.md`

## 전체 흐름

```
0 아이디어 백로그 → 1 Draft → 2 다듬기 → 3 Firestore 발행 → 4 배포(외부 채널) → 5 사후 점검
```

| 단계 | 소요 | 산출물 |
|:---:|:---:|---|
| 0 아이디어 | 수시 수집 | 백로그 1줄 |
| 1 Draft | 1~2회 작업 | `.snapshots/drafts/{slug}.md` 초안 |
| 2 다듬기 | 1회 작업 | 톤·SEO 검증 완료 초안 |
| 3 발행 | 10분 | Firestore published + Vercel 배포 |
| 4 배포 | 30분 | GeekNews + LinkedIn + X |
| 5 점검 | 24h 후 10분 | 통계 확인 |

---

## 단계 0 — 아이디어 수집 (수시)

발행 사이클에 상관없이 떠오르는 아이디어를 `blog-ideas.md` 에 1줄로 넣는다.

```markdown
- [YYYY-MM-DD] 제목 후보 | 왜 쓰는지 한 문장 | 출처/경험 링크
```

- 수집 기준: ① 직접 겪고 재현 가능한 사례 ② 2주 안에 쓸 수 있는 분량 ③ "이거 알면 도움 될 사람"이 명확한 주제
- 발행 시작 시(단계 1) 백로그에서 꺼내 체크

## 단계 1 — Draft

1. `node scripts/posts-snapshot.mjs pull` — 최신 동기화
2. `node scripts/extract-drafts.mjs` (또는 특정 slug 지정) — 초안 추출
3. 초안 작성: `blog-writing-tone.md` 의 프롬프트 가이드 + 카테고리별 톤 적용
   - 목표 톤: "~했습니다/입니다" 존댓말, 1인칭 경험 중심, 과한 수식어 금지
4. **Gate 1**: 초안에 아래 메타 필드가 모두 채워져 있는가
   - [ ] `summary` — 1~2문장 (비어있으면 SEO 손실, 필수)
   - [ ] `tags` — 검색 키워드 3~5개
   - [ ] `category` / `slug` — URL 확정
   - [ ] `images` — 대표 이미지 1장 (없으면 socialBanner 폴백이지만, OG 공유 품질 저하)

## 단계 2 — 다듬기

1. 에디터 또는 `#humanize-korean` 으로 윤문 (AI 교과서 톤·"여러분"·수식어 점검)
2. `blog-writing-tone.md` 의 피해야 할 표현 표로 최종 스캔
3. 구조 점검: 서론(왜 썼는지 경험) → 본문(코드/실측 중심) → 결론(솔직한 평가)
4. **Gate 2**: 소리 내어 읽었을 때 "옆 동료의 경험 공유"처럼 들리는가

## 단계 3 — Firestore 발행 + 배포

```bash
node scripts/apply-drafts.mjs --dry-run   # 변경 내용 확인
node scripts/apply-drafts.mjs             # posts.json 반영
node scripts/posts-snapshot.mjs push --dry-run
node scripts/posts-snapshot.mjs push      # Firestore
git add -A && git commit && git push      # Vercel 자동 배포
```

1. Vercel Production 배포 확인 (본문 URL 실제로 열림)
2. **Gate 3**:
   - [ ] 공개 URL에서 렌더링 정상
   - [ ] `sitemap.xml` 에 새 URL 포함
   - [ ] IndexNow 알림 발생 (Bing 즉시 색인)
   - [ ] GA4 이벤트 수집 확인 (다음 단계에서 채널별 추적)

## 단계 4 — 외부 채널 배포 (발행 즉시, 같은 날)

### 4-1. GeekNews (최우선)

1. [geeknews.io](https://geeknews.io) 로그인 → **글등록**
2. 입력 규칙:
   - URL: 원문 직접 URL (단축 URL ❌ — 삭제 대상)
   - 제목: 원 제목 그대로, 클릭베이트 ❌, 사이트명 생략 가능
   - 내용: 한글 요약 직접 작성 (Markdown OK, 이미지 ❌)
   - 타입: **뉴스** (Show는 직접 만든 서비스만 가능)
3. 등록 직후: 본인 투표(▲) + 개인 X 계정에 공유
4. **24h 점검**: 1페이지 안착 여부. 안 되면 코멘트 질문에 답하며 토론 참여
5. **규정 주의**: 특정 블로그만 반복 배포처럼 쓰는 계정은 노출 제한 — 월 1~2편 딥다이브면 안전. SEO형 대량 생산은 도메인 차단 대상

### 4-2. LinkedIn

3줄 요약 + 링크 템플릿:

```
{경험 한 문장: 어떤 상황에서 무엇을 해봤는지}
{핵심 인사이트 1~2줄: 읽기 전에 가치 전달}
{글 링크}
```

- 자기 홍보 톤 ❌, "기록했습니다" 톤 ○
- 발행 후 1~2시간 내 게시 (초기 노출 가중)

### 4-3. X (선택)

1줄 + 링크. GeekNews에 등록했다면 "GeekNews에 올렸습니다" 연결도 OK.

**Gate 4**: GeekNews 등록 완료 + LinkedIn 게시 완료 (X는 선택)

## 단계 5 — 사후 점검 (24h~48h 후)

- [ ] GA4: 유입 출처별 세션 확인 (geeknews / linkedin / search / direct)
- [ ] GSC/네이버 웹마스터: 색인·노출 트렌드 확인
- [ ] GeekNews: 최종 순위·코멘트 수 기록 → 다음 글의 제목·타이밍 참고
- [ ] 아이디어 백로그에서 소진 항목 체크, 다음 아이디어 1개 추가

---

## 자주 하는 실수 (반복 방지)

| 실수 | 방지 |
|---|---|
| summary 비어있어서 meta/OG 빈 공간 | Gate 1에서 필드 완결성 확인 |
| push 후 git push 빼먹어서 Vercel에 안 올라감 | 단계 3의 git push를 체크리스트에 포함 |
| 발행만 하고 배포 안 함 | 발행 = 배포 완료까지. Gate 4 통과 전 발행 "끝"으로 보지 않음 |
| GeekNews 등록 타이틀 클릭베이트화 | 원 제목 그대로 규칙 |
| 통계 미확인 | 단계 5를 발행 +24h 알림으로 고정 |
