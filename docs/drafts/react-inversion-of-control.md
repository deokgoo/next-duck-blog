# 누가 호출하는가 — React 컴포넌트에서 제어권이 넘어가는 순간

> 초안 (draft) — 2026-12-21

요즘 코드는 AI의 도움을 받아 많이 작성합니다. 그런데 정작 지시를 잘 하려면 용어를 알아야 합니다. 용어를 모르면 "아 그거 말야"로 어물전 망신만 하지, 상대는 추측할 수밖에 없습니다. 추측으로 지시할 때와 용어로 지시할 때 만들어지는 결과물의 차이는 생각보다 큽니다.

이 글은 그 용어와 지식을 함께 기록해 두려고 씁니다. 키워드는 제어의 역전(Inversion of Control, IoC)입니다. 그리고 React에서 제어권은 한 번이 아니라 세 가지 형태로 넘어갑니다.

1. **실행 시점의 제어권** — React가 내 코드를 호출한다
2. **조립과 정책의 제어권** — 컴파운드 컴포넌트에서 쓰는 쪽이 구조를 조립한다
3. **상태 소유권의 제어권** — controlled/uncontrolled 패턴에서 상태까지 쓰는 쪽에 넘어간다

서로 다른 종류의 역전인데, 하나를 뭉뚱그려 "IoC"라고 부르면 용어가 무의미해집니다. 세 개를 구분해서 따라가 보려고 합니다.

## 제어의 역전(IoC)이란

일반적인 코드에서 실행 흐름의 제어권은 호출하는 쪽에 있습니다. 내가 함수를 부르고, 내가 순서를 정하고, 내가 결과를 받습니다.

IoC는 이 제어권이 역전되는 구조입니다. 내 코드가 외부 실체(프레임워크, 컨테이너)에 등록해 두고, 실행 시점과 순서는 그 실체가 결정합니다. 가장 유명한 표현이 할리우드 원칙입니다.

> "Don't call us, we'll call you."
> (우리가 부를 테니, 먼저 연락하지 마라.)

가장 명확한 구분은 라이브러리와 프레임워크입니다.

- 라이브러리: 내가 부른다. 제어권은 나에게 남는다.
- 프레임워크: 나를 부른다. 제어권이 넘어간다.

IoC는 특정 기술이나 라이브러리가 아니라, "실행의 흐름을 누가 쥐고 있느냐"에 관한 원칙입니다.

## 역사, 짧게

- 1988년: 랄프 존슨(Ralph Johnson)과 브라이언 푸트(Brian Foote)의 논문 *Designing Reusable Classes*에서 IoC라는 용어가 처음 등장합니다. 파울러가 나중에 남긴 어원 노트에 따르면 두 저자 본인도 이 출처를 인정했습니다.
- 1995년: GoF 디자인 패턴 책이 프레임워크와 라이브러리를 가르는 기준으로 제어 역전을 다룹니다.
- 2004년: 마틴 파울러(Martin Fowler)가 IoC 구현 방식 중 "객체를 연결하는 방식"을(dependency injection, DI)이라는 별도 용어로 명명합니다.

정리하면 IoC는 원칙이고, DI는 그 구현 방식 중 하나입니다. 다만 React Context는 DI와 같은 것으로 묶으면 안 됩니다. Context는 컨테이너가 의존성을 해결하는 DI가 아니라 Provider 값을 내려보내는 상태 공유이며, useContext로 읽어가는 점에서 암묵적 의존성에 가깝습니다.

## React에서의 IoC — 선언적 렌더링

React의 핵심 증거는 콜백이 아닙니다. 선언적 렌더링입니다.

기존 코드는 "DOM을 이렇게 바꿔라"라고 말했습니다. React는 "이 상태일 때 UI는 이렇게 생겼다"라고만 선언합니다.

```tsx
function Counter() {
  const [count, setCount] = useState(0);
  return (
    <>
      <p>{count}</p>
      <button onClick={() => setCount(count + 1)}>+1</button>
    </>
  );
}
```

버튼을 눌렀을 때 p 요소를 찾아서 텍스트를 바꾸는 코드는 없습니다. count가 0일 때 UI가 이렇게 보인다는 관계만 선언했습니다. count가 바뀌었을 때 DOM을 언제, 어떻게 갱신할지는 전부 React가 결정합니다. 렌더링의 시점과 방법은 내 손에 없습니다.

onClick, useEffect는 같은 원리의 보조 예시입니다. 콜백을 등록해 두고, 프레임워크가 적절한 시점에 호출합니다. 다만 콜백 등록이 전부 IoC는 아닙니다 — IoC는 콜백을 받은 쪽이 실행 시점과 흐름을 결정하는 구조의 성질을 가리킵니다.

한 가지 명시할 점이 있습니다. React는 스스로를 라이브러리라고 부릅니다. 하지만 렌더링 제어권만큼은 프레임워크처럼 가져갑니다. 실행 흐름은 내 main()를 통과하지 않고 React의 렌더러를 통과합니다.

## 컴파운드 컴포넌트 — 조립 제어권이 쓰는 쪽에

첫 번째 역전의 방향은 개발자가 React에게 제어권을 넘기는 것이었습니다. 두 번째 역전부터는 방향이 반대입니다. 이번에는 컴포넌트 설계자가 그 컴포넌트를 쓰는 쪽에게 제어권을 넘겨줍니다. 컴파운드 컴포넌트(compound component)가 그 대표 패턴입니다.

기능과 밀접하게 연결된 하위 컴포넌트들을 묶어 하나의 컴포넌트처럼 쓰되, 각자 독립적으로 조립할 수 있게 하는 방식입니다. 부모가 Context로 상태와 조율 로직을 제공하고, 자식은 자기 정체성과 외형만 선언합니다.

```tsx
import { createContext, useContext, useState, type ReactNode } from "react";

type TabsContextValue = { active: string; setActive: (id: string) => void };
const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error("Tabs 컴포넌트 안에서 사용하세요");
  return ctx;
}

export function Tabs({ children }: { children: ReactNode }) {
  const [active, setActive] = useState("");
  return (
    <TabsContext.Provider value={{ active, setActive }}>
      <div role="tablist">{children}</div>
    </TabsContext.Provider>
  );
}

Tabs.Tab = function Tab({ id, children }: { id: string; children: ReactNode }) {
  const { active, setActive } = useTabsContext();
  return (
    <button role="tab" aria-selected={active === id} onClick={() => setActive(id)}>
      {children}
    </button>
  );
};

Tabs.Panel = function Panel({ id, children }: { id: string; children: ReactNode }) {
  const { active } = useTabsContext();
  if (active !== id) return null;
  return <div role="tabpanel">{children}</div>;
};
```

```tsx
<Tabs>
  <Tabs.Tab id="a">탭 1</Tabs.Tab>
  <Tabs.Panel id="a">내용 1</Tabs.Panel>
  <Tabs.Tab id="b">탭 2</Tabs.Tab>
  <Tabs.Panel id="b">내용 2</Tabs.Panel>
</Tabs>
```

Tab과 Panel의 배치는 고정되어 있지 않습니다. 번갈아 배치할 수도 있고, Panel을 생략할 수도 있습니다. 이 예시를 번갈아 쓴 것은 조립 자유도를 보여주기 위한 의도입니다. 그런데 이 자유도에는 접근성과의 충돌이 하나 있습니다. ARIA 탭 패턴은 role="tablist" 안에 role="tab" 버튼들만 모으고, 각 탭이 aria-controls로 연결된 role="tabpanel"를 가리키도록 구조를 정합니다. Tab과 Panel을 번갈아 배치하면 이렇게 '탭들만 모은 tablist'를 만들 수 없어서, 접근성 구조와 맞지 않습니다.

그래서 실제 사용에서는 Tabs.List처럼 탭 버튼들을 모아 주는 하위 컴포넌트가 필요합니다. 조립 자유도를 유지하면서도 접근성 있는 탭 구조를 선택할 수 있게, 설계자가 묶음 구조까지 함께 제공하는 셈입니다. 접근성을 무시한 조립 자유도는 곧바로 접근성 위반으로 이어집니다.

제어권이 어디로 갔는지 보면:

- `Tabs.Tab`은 "언제 보이는지", "어떤 상태인지"를 결정하지 않습니다. 자기 정체성(id)과 외형만 선언합니다.
- active 상태, 전환 로직, Tab과 Panel의 조율은 전부 부모 Tabs가 Context로 관리합니다.
- 쓰는 쪽은 원하는 순서대로 구조를 조립하기만 합니다.

자식은 선언하고, 부모가 통제하고, 쓰는 쪽이 조립합니다. 제어 설계자에서 쓰는 쪽으로 제어권이 넘어가는 방향입니다.

그리고 조율이 Context로 주입되기 때문에 중간 컴포넌트가 prop을 들고 다닐 필요가 없습니다. prop drilling 회피는 이런 제어권 넘기의 결과이지, 이 패턴을 쓰는 이유 자체가 아닙니다.

## controlled/uncontrolled — 상태 소유권까지 쓰는 쪽에

세 번째 역전은 더 깊습니다. 상태 소유권까지 쓰는 쪽에 넘어갑니다.

controlled 패턴은 value와 onChange를 받고, uncontrolled는 defaultValue를 받아 컴포넌트가 상태를 가집니다. 앞의 Tabs에 둘 다 지원하게 하면 이렇게 됩니다.

```tsx
type TabsProps = {
  children: ReactNode;
  value?: string;         // controlled: 상태는 쓰는 쪽의 것
  defaultValue?: string;  // uncontrolled: 상태는 컴포넌트의 것
  onChange?: (id: string) => void;  // 모드와 무관하게 항상 호출되는 통지 콜백
};

export function Tabs({ children, value, defaultValue, onChange }: TabsProps) {
  const [internal, setInternal] = useState(defaultValue ?? "");
  const isControlled = value !== undefined;
  const active = isControlled ? value : internal;

  // controlled든 uncontrolled든 onChange는 항상 호출됩니다.
  const setActive = useCallback((id: string) => {
    if (!isControlled) setInternal(id);
    onChange?.(id);
  }, [isControlled, onChange]);

  const contextValue = useMemo(() => ({ active, setActive }), [active, setActive]);

  return (
    <TabsContext.Provider value={contextValue}>
      {children}
    </TabsContext.Provider>
  );
}
```

```tsx
// uncontrolled — 상태는 컴포넌트가 가짐
<Tabs defaultValue="a">...</Tabs>

// controlled — 상태는 쓰는 쪽이 가짐
function Page() {
  const [tab, setTab] = useState("a");
  return <Tabs value={tab} onChange={setTab}>...</Tabs>;
}
```

- controlled: 쓰는 쪽이 상태를 가집니다. Tabs는 뷰와 이벤트 발생기일 뿐입니다. 쓰는 쪽은 "폼을 제출할 때 탭을 넘겨라", "URL에서 탭을 복원해라"처럼 상태의 정책을 직접 정할 수 있습니다.
- uncontrolled: Tabs가 내부 상태를 가집니다. 단순하게 쓸 때만 필요합니다.

컴파운드 컴포넌트가 조율 로직을 제공하고, controlled/uncontrolled는 상태의 소유주가 누구인지를 정합니다. 소유권을 받은 쪽은 상태를 컴포넌트 밖으로 꺼내서 관리할 수도 있습니다.

## 비용 — 제어권을 넘기면 따라오는 것

제어권을 넘기는 것은 공짜가 아닙니다.

프레임워크와 부모가 호출 시점을 결정하기 때문에 실행 흐름이 코드에 드러나지 않습니다. 위에서 아래로 읽어서 흐름을 찾을 수 없고, 브레이크포인트가 순서대로 잡히지 않아 명령형 코드보다 디버깅이 어렵습니다. Context도 예외가 아닙니다 — "의존성 없이 주입된다"고 보이지만, 실제로는 모든 하위가 같은 컨텍스트에 숨은 결합으로 묶입니다. 경계 없이 제어권을 넘기면 데이터 흐름이 불투명해지고 컴포넌트가 블랙박스가 됩니다. 넘긴 만큼 경계를 명시적으로 만들어 두는 것이 함께 필요합니다.

두 번째 비용은 리렌더링 격리의 약화입니다. **제어권을 넘길수록 리렌더링 격리는 약해집니다.** 세 번째 축(상태 소유권)과 직접 연결되는 지점입니다.

uncontrolled 컴파운드 구조에서는 상태가 Tabs 안에 있고, Tab/Panel 엘리먼트는 쓰는 쪽이 만들어서 children으로 넘깁니다. 이 구조에서 Context를 구독하지 않는 자식은 리렌더링되지 않고, 구독하는 Tab/Panel만 Context 변경으로 리렌더링됩니다. 메커니즘은 두 가지로 나눠서 봅니다.

첫째, **상태 소유자와 엘리먼트 생성자의 분리**. active 상태는 Tabs가 소유하지만, Tab/Panel 엘리먼트는 쓰는 쪽이 렌더링해서 만들어 넘긴 것입니다. Tabs가 리렌더링돼도 쓰는 쪽이 만든 엘리먼트는 새로 만들어지지 않고 그대로 재사용됩니다. 즉 Tabs의 상태 변경이 쓰는 쪽의 엘리먼트 트리까지 번지지 않습니다.

둘째, **Context 구독 단위의 선택적 전파**. Provider의 값이 바뀌면 React는 그 컨텍스트를 구독하는 컴포넌트(Tab, Panel)만 골라서 리렌더링합니다. 구독하지 않는 자식은 같은 트리 안에 있어도 리렌더링되지 않습니다.

controlled로 상태 소유권을 쓰는 쪽에 넘기면 이 이점은 약해집니다. 상태가 App으로 올라가면 탭이 바뀔 때마다 App이 리렌더링되고, App이 만든 자식 엘리먼트도 다시 만들어질 수 있습니다. 하지만 controlled라고 해서 자식이 무조건 전부 리렌더링되는 것은 아닙니다. 상태 소유 컴포넌트를 트리의 더 아래로 분리하거나, 자식을 children prop으로 넘기면 리렌더링 격리를 유지할 수 있습니다. React Compiler를 쓰는 환경에서는 이런 리렌더링 비용도 대부분 완화됩니다. 그래도 controlled는 소유권을 얻는 대신 렌더링 격리를 내줄 수 있다는 교환(trade-off)이라는 점은 남습니다.

전통적인 해법 하나도 알아두세요. Context value 객체를 매 렌더링마다 새로 만들면 구독자 전원이 리렌더링됩니다. 그래서 value를 `useMemo`로 감싸는 것이 전통적인 해법이었는데, 이는 React Compiler를 쓰지 않을 때의 이야기입니다. 컴파일러를 켠 환경에서는 이런 수동 메모이제이션이 대부분 자동 처리됩니다. 다만 Context 값이 바뀌면 구독자가 리렌더링되는 것 자체는 시맨틱하게 필요한 처리라, 컴파일러로도 사라지지 않습니다.

## 레시피 — 상황별 지시문

### ① 조립 위임 — 컴파운드 컴포넌트

상황: 하나의 컴포넌트처럼 쓰되, 내부 구조의 조립 순서와 배치는 내가 정하고 싶다.

> 컴파운드 컴포넌트로 만들어줘. 하위 컴포넌트를 조립하는 건 쓰는 쪽에 맡기고, 상태와 조율 로직은 부모가 Context로 관리하게 해줘.

만들어지는 것: 조립 자유도. 방지되는 것: 상태와 조율 로직이 여기저기 흩어지는 것.

### ② 상태 소유권 이전 — controlled/uncontrolled

상황: 상태의 저장 위치(소유권)를 컴포넌트 밖으로 꺼내서 직접 관리하고 싶다.

> 상태는 controlled/uncontrolled 둘 다 지원하게 해줘. value/onChange로 외부에서 소유할 수 있게 하고, defaultValue로 컴포넌트 내부 소유도 되게 해줘. onChange는 모드와 무관하게 항상 호출되는 통지 콜백으로 두어줘.

만들어지는 것: 소유권을 선택적으로 이전할 수 있는 상태. 방지되는 것: 모드가 바뀔 때 onChange가 조용히 사라지는 것.

### ③ 정책 분리 — slot / render prop

상황: 렌더링할 내용은 내가 정하되, 언제·어떤 순서로 렌더할지는 컴포넌트가 결정했으면 한다.

> 내용은 slot(또는 render prop)으로 넘기는 정책을 분리해줘. 무엇을 렌더할지는 쓰는 쪽이 정하고, 렌더링 시점과 순서는 컴포넌트가 결정하게 해줘.

만들어지는 것: 내용과 렌더링 정책의 분리. 방지되는 것: 호출하는 쪽이 렌더링 시점을 임의로 바꾸는 것.

### ④ 로직 재사용 — headless 훅

상황: UI 없이 상태 관리 로직만 다른 곳에서도 재사용하고 싶다.

> UI는 분리하고 로직은 headless 훅으로 빼줘. 렌더링은 쓰는 쪽이 하고, 상태 관리 로직만 훅으로 재사용하게 해줘.

만들어지는 것: 로직의 재사용성. 방지되는 것: UI와 로직이 얽혀서 다른 곳에서 쓰기 어려운 것.

### ⑤ 리렌더링 격리

상황: 상태 변경이 불필요한 하위 트리까지 리렌더링시키는 것이 걱정된다.

> 상태는 컴포넌트 안에 두고(uncontrolled) Context 구독 범위를 좁혀줘. controlled는 소유권을 얻는 대신 렌더링 격리를 내줄 수 있음을 감안하고, 필요하면 상태 소유 컴포넌트를 분리하거나 children prop으로 격리를 유지해줘.

만들어지는 것: 좁은 리렌더링 범위. 방지되는 것: 구독하지 않는 하위 트리까지 함께 리렌더링되는 것.

## 결론 — 도입으로 돌아가서

이 글은 AI에게 지시하려면 용어가 필요하다는 이야기로 시작했습니다. 그 이야기로 돌아갑니다.

- Before: "Tabs 컴포넌트 만들어줘"
- After: "컴파운드 컴포넌트로 만들고, 상태는 controlled/uncontrolled 둘 다 지원하게 해줘. onChange는 모드와 무관하게 항상 호출되는 통지 콜백으로 두고, 조립은 쓰는 쪽에 맡기되 접근성을 위해 탭 버튼만 모은 tablist 구조(Tabs.List)도 함께 제공하게 해줘."

첫 번째 지시가 만드는 건 구조가 고정되고 상태가 내부에 남은 컴포넌트입니다. 만들어진 방식대로만 쓸 수 있습니다. 두 번째 지시가 만드는 건 쓰는 쪽이 구조를 조립하고 상태를 소유하며, 컴포넌트는 조율 로직만 제공하는 컴포넌트입니다. 지시의 차이가 결과물의 차이입니다.

IoC는 제어권을 넘기는 원칙입니다. React는 그 원칙 위에 서서 렌더링의 제어권을 가져가고 내 코드를 호출합니다. 컴파운드 컴포넌트와 controlled 패턴은 그 원칙을 컴포넌트 설계에서 쓰는 방식입니다 — 조립의 제어권과 상태 소유권이 쓰는 쪽에 넘어갑니다.

용어를 아는 것은 뽐내려고가 아닙니다. 내 지시가 내 결과물이 되도록 하려고 기록해 두었습니다.