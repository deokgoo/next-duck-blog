These days I write a lot of code with AI's help. But to give good instructions, you actually need to know the terminology. If you don't know the terms, you just end up making a fool of yourself with "you know, that thing," and the other side has no choice but to guess. The difference between instructing by guesswork and instructing with proper terminology is bigger than you might think.

I'm writing this post to record that terminology and knowledge together. The keyword is Inversion of Control (IoC). And in React, control doesn't pass over once — it passes over in three forms.

1. **Control over execution timing** — React calls my code
2. **Control over composition and policy** — in compound components, the consumer assembles the structure
3. **Control over state ownership** — in the controlled/uncontrolled pattern, even state passes to the consumer

These are different kinds of inversion, and if you lump them together and call them all "IoC," the term becomes meaningless. I want to distinguish the three and follow them.

## What is Inversion of Control (IoC)

In ordinary code, control of the execution flow belongs to the caller. I call the function, I decide the order, I receive the result.

IoC is a structure where this control is inverted. My code is registered with an external entity (a framework, a container), and that entity decides when and in what order things run. The most famous expression is the Hollywood principle.

> "Don't call us, we'll call you."

The clearest distinction is between libraries and frameworks.

- Library: I call it. Control stays with me.
- Framework: it calls me. Control passes over.

IoC is not a specific technology or library — it's a principle about "who holds the flow of execution."

## A brief history

- 1988: The term IoC first appears in Ralph Johnson and Brian Foote's paper *Designing Reusable Classes*. According to an etymology note Fowler left later, the two authors themselves acknowledged this source.
- 1995: The GoF design patterns book covers inversion of control as the criterion that separates frameworks from libraries.
- 2004: Martin Fowler names one IoC implementation approach — "the way objects are wired together" — with a separate term: dependency injection (DI).

To sum up: IoC is the principle, and DI is one of its implementation approaches. But React Context should not be equated with DI. Context is not a container resolving dependencies; it's state sharing that passes Provider values down, and since you read it with useContext, it's closer to implicit dependency.

## IoC in React — declarative rendering

The core evidence in React is not callbacks. It's declarative rendering.

Traditional code said "change the DOM like this." React only declares "when the state is this, the UI looks like this."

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

There is no code that finds the p element and changes its text when the button is pressed. I only declared the relationship that the UI looks like this when count is 0. When count changes, React decides everything about when and how the DOM is updated. The timing and method of rendering are not in my hands.

onClick and useEffect are supporting examples of the same principle. You register a callback, and the framework calls it at the right moment. But registering a callback is not by itself IoC — IoC refers to the property of a structure where the side that receives the callback decides the execution timing and flow.

One thing to note: React calls itself a library. But when it comes to rendering control, it behaves like a framework. The execution flow does not pass through my main(); it passes through React's renderer.

## Compound components — composition control to the consumer

The direction of the first inversion was the developer handing control to React. From the second inversion onward, the direction is reversed. This time the component designer hands control to the side that uses the component. The compound component is the representative pattern.

It's a way of bundling closely related subcomponents so they're used as one component, while each can be composed independently. The parent provides state and coordination logic through Context, and children only declare their identity and appearance.

```tsx
import { createContext, useContext, useState, type ReactNode } from "react";

type TabsContextValue = { active: string; setActive: (id: string) => void };
const TabsContext = createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const ctx = useContext(TabsContext);
  if (!ctx) throw new Error("Use inside the Tabs component");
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
  <Tabs.Tab id="a">Tab 1</Tabs.Tab>
  <Tabs.Panel id="a">Content 1</Tabs.Panel>
  <Tabs.Tab id="b">Tab 2</Tabs.Tab>
  <Tabs.Panel id="b">Content 2</Tabs.Panel>
</Tabs>
```

The arrangement of Tab and Panel is not fixed. You can interleave them, or omit Panel. This example interleaves them deliberately, to show composition freedom. But this freedom has one conflict with accessibility. The ARIA tabs pattern defines a structure where role="tab" buttons are grouped inside role="tablist," and each tab points to the role="tabpanel" it's connected to via aria-controls. If you interleave Tab and Panel, you can't make a "tablist containing only tabs," so it doesn't fit the accessibility structure.

So in real usage you need a subcomponent like Tabs.List that gathers the tab buttons. The designer provides the grouping structure too, so you can keep composition freedom while choosing an accessible tab structure. Composition freedom that ignores accessibility leads directly to accessibility violations.

Looking at where control went:

- `Tabs.Tab` does not decide "when it's visible" or "what state it's in." It only declares its identity (id) and appearance.
- The active state, switching logic, and Tab/Panel coordination are all managed by the parent Tabs through Context.
- The consumer just assembles the structure in whatever order they want.

Children declare, the parent controls, the consumer composes. This is the direction of control passing from the control designer to the consumer.

And because coordination is injected through Context, intermediate components don't need to carry props around. Avoiding prop drilling is a result of this handing-over of control, not the reason for using the pattern itself.

## controlled/uncontrolled — state ownership to the consumer too

The third inversion goes deeper. Even state ownership passes to the consumer.

The controlled pattern takes value and onChange; uncontrolled takes defaultValue and the component holds the state. If you make the Tabs above support both, it looks like this.

```tsx
type TabsProps = {
  children: ReactNode;
  value?: string;         // controlled: state belongs to the consumer
  defaultValue?: string;  // uncontrolled: state belongs to the component
  onChange?: (id: string) => void;  // notification callback always called regardless of mode
};

export function Tabs({ children, value, defaultValue, onChange }: TabsProps) {
  const [internal, setInternal] = useState(defaultValue ?? "");
  const isControlled = value !== undefined;
  const active = isControlled ? value : internal;

  // onChange is always called in both controlled and uncontrolled.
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
// uncontrolled — state is held by the component
<Tabs defaultValue="a">...</Tabs>

// controlled — state is held by the consumer
function Page() {
  const [tab, setTab] = useState("a");
  return <Tabs value={tab} onChange={setTab}>...</Tabs>;
}
```

- controlled: the consumer holds the state. Tabs is just a view and an event emitter. The consumer can decide state policy directly — "pass the tab when the form is submitted," "restore the tab from the URL."
- uncontrolled: Tabs holds internal state. You only need it for simple usage.

The compound component provides the coordination logic, and controlled/uncontrolled decides who owns the state. The side that receives ownership can also move state out of the component and manage it.

## The cost — what comes with handing over control

Handing over control is not free.

Because the framework and the parent decide when things are called, the execution flow is not visible in the code. You can't read top to bottom to find the flow, and breakpoints don't line up in order, making debugging harder than imperative code. Context is no exception — it looks like "injection without dependencies," but in reality all subcomponents are bound together by hidden coupling to the same context. If you hand over control without boundaries, the data flow becomes opaque and components become black boxes. As much as you hand over, you need to make boundaries explicit alongside it.

The second cost is weakened re-render isolation. **The more control you hand over, the weaker re-render isolation becomes.** This is the point directly connected to the third axis (state ownership).

In an uncontrolled compound structure, state lives inside Tabs, and the consumer creates the Tab/Panel elements and passes them as children. In this structure, children that don't subscribe to Context are not re-rendered; only the subscribing Tab/Panel re-render when Context changes. The mechanism splits into two.

First, **separation of state owner and element creator**. Tabs owns the active state, but the Tab/Panel elements are created by the consumer's rendering and passed in. Even if Tabs re-renders, the elements the consumer created are not recreated — they're reused as-is. So a state change in Tabs doesn't spread to the consumer's element tree.

Second, **selective propagation at the Context subscription unit**. When the Provider's value changes, React re-renders only the components subscribing to that context (Tab, Panel). Children that don't subscribe are not re-rendered even if they're inside the same tree.

If you hand state ownership to the consumer with controlled, this benefit weakens. If state moves up to App, App re-renders every time the tab changes, and the child elements App created may be recreated too. But controlled doesn't mean all children unconditionally re-render. You can keep re-render isolation by separating the state-owning component further down the tree, or by passing children as a children prop. In environments using React Compiler, most of this re-render cost is mitigated. Still, controlled remains a trade-off: you gain ownership but may give up render isolation.

Keep one traditional solution in mind too. If you create a new Context value object on every render, all subscribers re-render. Wrapping value in `useMemo` was the traditional solution, but that's a story for when you're not using React Compiler. With the compiler on, this kind of manual memoization is mostly handled automatically. That said, subscribers re-rendering when the Context value changes is semantically necessary processing, so it doesn't disappear even with a compiler.

## Recipes — instructions by situation

### ① Composition delegation — compound component

Situation: I want it used as one component, but I want to decide the assembly order and arrangement of the internal structure.

> Make it a compound component. Let the consumer assemble the subcomponents, and have the parent manage state and coordination logic through Context.

What you get: composition freedom. What you prevent: state and coordination logic scattered all over.

### ② Transferring state ownership — controlled/uncontrolled

Situation: I want to move state storage (ownership) out of the component and manage it directly.

> Make the state support both controlled and uncontrolled. Let it be owned externally via value/onChange, and owned internally by the component via defaultValue. Make onChange a notification callback that's always called regardless of mode.

What you get: state whose ownership can be transferred selectively. What you prevent: onChange silently disappearing when the mode changes.

### ③ Policy separation — slot / render prop

Situation: I decide what to render, but I want the component to decide when and in what order to render it.

> Separate the policy of passing content through a slot (or render prop). The consumer decides what to render; the component decides the rendering timing and order.

What you get: separation of content and rendering policy. What you prevent: the caller arbitrarily changing the rendering timing.

### ④ Logic reuse — headless hook

Situation: I want to reuse state management logic elsewhere without the UI.

> Separate the UI and extract the logic into a headless hook. The consumer renders; only the state management logic is reused through the hook.

What you get: reusability of logic. What you prevent: UI and logic being tangled so they're hard to use elsewhere.

### ⑤ Re-render isolation

Situation: I'm worried state changes re-render even subtrees that don't need it.

> Keep state inside the component (uncontrolled) and narrow the Context subscription scope. Keep in mind that controlled can trade render isolation for ownership, and if needed, separate the state-owning component or pass children as a children prop to keep isolation.

What you get: a narrow re-render scope. What you prevent: subtrees that don't subscribe re-rendering along with it.

## Conclusion — back to the introduction

This post started with the idea that instructing AI requires terminology. Let's go back to that.

- Before: "Make a Tabs component"
- After: "Make it a compound component, and support both controlled and uncontrolled state. Keep onChange as a notification callback that's always called regardless of mode, and let the consumer do the composition — but also provide a tablist structure that gathers only the tab buttons (Tabs.List) for accessibility."

What the first instruction makes is a component with a fixed structure and state left inside. You can only use it the way it was made. What the second instruction makes is a component where the consumer assembles the structure and owns the state, and the component only provides coordination logic. The difference in instruction is the difference in the result.

IoC is the principle of handing over control. React stands on that principle, takes rendering control, and calls my code. Compound components and the controlled pattern are ways of applying that principle in component design — composition control and state ownership pass to the consumer.

Knowing terminology is not about showing off. I recorded it so my instructions become my results.