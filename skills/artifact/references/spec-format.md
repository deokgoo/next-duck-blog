# 아티팩트 spec 포맷 명세

json-render 스펙 아티팩트의 저장 형식, 카탈로그 스키마, 알려진 함을 기록한다.
소스: `next-duck-blog/lib/artifactCatalog.ts` (카탈로그), `components/artifact/ArtifactSpecRenderer.tsx` (렌더러).

## 1. spec 최상위 구조

```json
{
  "root": "page",
  "state": { "카운트": 0 },
  "elements": {
    "page": {
      "type": "Stack",
      "props": { "gap": 16 },
      "children": ["hero", "section1"]
    },
    "hero": { "type": "Text", "props": { "content": "제목", "variant": "h1" } }
  }
}
```

- `root`: 시작 요소의 id
- `elements`: `id → 노드` 사전. `children`은 id 참조 배열만 담는다(그래프). 같은 노드 재사용 가능.
- `state`: initialState. 선택 사항.
- 노드는 `type`(카탈로그 컴포넌트명) + `props` + 선택적 `children`(slot 있는 컴포넌트만).

## 2. 상태 바인딩

- props에서 양방향 바인딩: `{ "$bindState": "/경로" }` (예: `value: { "$bindState": "/카운트" }`)
- built-in `setState` 액션 params는 `statePath` / `value` 를 사용한다.
- 바인딩 대상 컴포넌트: TextInput(`value`), Textarea(`value`), Select(`value`), Checkbox(`checked`).

## 3. 카탈로그 — 17개 컴포넌트 props 스키마

| 컴포넌트 | props | 비고 |
|---|---|---|
| Stack | direction(v/h, 기본 v), gap(0–64, 기본 12), align, justify, wrap, padding | slot 있음. 모든 레이아웃의 기본 |
| Card | title?, subtitle? | slot 있음 |
| Text | content(필수), variant(h1/h2/h3/body/caption/muted/code, 기본 body) | code는 pre 블록(줄바꿈 보존) |
| Button | label(필수), variant(primary/secondary/ghost/danger), size(sm/md), disabled | press에 액션 바인딩 |
| TextInput | label?, placeholder?, value($bindState), type(text/number/email/url/date) | |
| Textarea | label?, placeholder?, value($bindState), rows(2–20, 기본 4) | |
| Select | label?, value($bindState), options(문자열[] 또는 {label,value}[]) | |
| Checkbox | label(필수), checked($bindState) | |
| Badge | label(필수), tone(default/info/success/warning/danger) | |
| Stat | label(필수), value(문자열), hint? | |
| Alert | tone(info/success/warning/danger), title?, message(필수) | slot 있음 |
| ProgressBar | value(≥0), max(기본 100), label? | |
| Divider | (없음) | |
| Image | src(필수), alt, caption? | |
| LinkButton | href(필수), label(필수), variant(primary/secondary/ghost) | |
| DataTable | columns(string[]), rows(**string[][]**) | ⚠️ 함 1 |
| Mermaid | chart(머메이드 소스), caption? | ⚠️ 함 2. 라이브러리 지연 로드 |
| Chart | type(line/bar), labels(string[]), series({label,data,color?}[]), horizontal?, colorByValue?, ySuffix?, height?, caption? | chart.js 지연 로드. colorByValue: 단일 막대 시리즈에 값 부호별 초록/빨강 |

### Mermaid vs Chart 선택 규칙 (혼동 금지)

- **숫자 데이터 시각화 → Chart**: 시계열 추이, 값 비교, 막대/라인 차트. x축에 날짜나 수치 라벨이 있으면 무조건 Chart.
- **구조/흐름/관계 → Mermaid**: 플로우차트, 시퀀스, 클래스도, 마인드맵, 간트.
- **Mermaid `xychart-beta`는 쓰지 않는다** — 축 라벨·날짜 처리가 미약해서 실제 데이터에는 부적합. 데이터 차트는 항상 Chart.
- 판단 기준이 모호하면: "xlsx에 넣을 데이터면 Chart, 화이트보드 그림이면 Mermaid".

## 4. 알려진 함 (실제로 밟은 것들)

1. **DataTable rows는 2중 배열** — `rows: [["a","b"],["c","d"]]`. 평탄 배열(`["a","b"]`)이면 크래시한다.
2. **Mermaid 줄바꿈은 `<br/>`** — chart 라벨 안에서 `\n`은 동작하지 않는다. `A["첫줄<br/>둘째줄"]`.
3. **Text code variant는 pre 블록** — 인라인 code가 아니므로 `\n`이 그대로 보존된다. JSON 예시 등을 넣기 좋다.
4. **기본 visibility는 private** — 공개하려면 발행 시 `--visibility public`을 명시해야 한다.
5. **Firestore의 spec은 문자열** — 객체가 아니라 `JSON.stringify`한 문자열로 저장된다. 스키마 검증은 클라이언트(zod)가 한다.

## 5. 작성 워크플로

1. 로컬에 `~/artifacts/{name}/spec.json` 작성
2. 미리보기: `node scripts/artifact-preview.mjs` → `~/artifacts/_preview/`의 정적 HTML을 브라우저로 확인
3. 발행: `node "$CLI" create --kind spec --slug {slug} --spec {path} --title "..." --summary "..." --visibility public` (`$CLI`는 `~/.config/artifact/config.json`의 `cli`에서 해석)
4. 수정: `node "$CLI" update --slug {slug} --spec {path}` (Firestore는 최신본만 갱신, 이력 로컬 유지)

검증 원칙: 발행 후 브라우저에서 직접 렌더 확인(콘솔 에러 0 + 내용 스냅샷). `ok: true` 응답만 믿지 않는다.