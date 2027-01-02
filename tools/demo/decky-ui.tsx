// Nachbau des Wenigen, was Heimspiel aus @decky/ui braucht, für einen gewöhnlichen Browser: Fokus wie mit dem
// Steuerkreuz, die Tasten eines Controllers und Steams Navigation.
import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export const GamepadButton = {
  INVALID: 0,
  OK: 1,
  CANCEL: 2,
  SECONDARY: 3,
  OPTIONS: 4,
  BUMPER_LEFT: 5,
  BUMPER_RIGHT: 6,
  TRIGGER_LEFT: 7,
  TRIGGER_RIGHT: 8,
  DIR_UP: 9,
  DIR_DOWN: 10,
  DIR_LEFT: 11,
  DIR_RIGHT: 12,
  SELECT: 13,
  START: 14,
} as const;
export type GamepadButton = number;
export interface GamepadEvent {
  detail: { button: number };
  preventDefault(): void;
  stopPropagation(): void;
}

/* ---------- Fokus ---------- */

interface Node {
  el: HTMLElement;
  props: any;
  set: (on: boolean) => void;
}
const nodes = new Map<HTMLElement, Node>();
let current: Node | undefined;
const watching = new Set<() => void>();
const moved = () => watching.forEach((f) => f());
export const onFocusMoved = (f: () => void) => (watching.add(f), () => void watching.delete(f));

function focus(node: Node) {
  if (current === node) return;
  current?.el.classList.remove("gpfocus");
  current?.set(false);
  current = node;
  node.el.classList.add("gpfocus");
  node.set(true);
  node.props.onGamepadFocus?.();
  moved();
}
const inner = (el: HTMLElement) => [...nodes.values()].filter((n) => n.el !== el && el.contains(n.el));
const leaf = (n: Node) => !inner(n.el).length;
const inOrder = (list: Node[]) => list.sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1));
function take(el: HTMLElement) {
  const node = nodes.get(el);
  if (!node) return;
  const within = inOrder(inner(el).filter(leaf));
  focus(within.find((n) => n.props.preferredFocus) ?? within[0] ?? node);
}
/** Die Knoten vom gewählten nach außen. */
function path(): Node[] {
  const out: Node[] = [];
  for (let el: HTMLElement | null = current?.el.isConnected ? current.el : null; el; el = el.parentElement) {
    const n = nodes.get(el);
    if (n) out.push(n);
  }
  return out;
}

const DIR: Record<number, [number, number]> = { [GamepadButton.DIR_UP]: [0, -1], [GamepadButton.DIR_DOWN]: [0, 1], [GamepadButton.DIR_LEFT]: [-1, 0], [GamepadButton.DIR_RIGHT]: [1, 0] };
/** Wie Steam: der nächste Nachbar in dieser Richtung. */
function nearest([dx, dy]: [number, number]) {
  const all = [...nodes.values()].filter((n) => n.el.isConnected && leaf(n) && n.el.getClientRects().length);
  if (!current?.el.isConnected) return all[0] && focus(all[0]);
  const from = current.el.getBoundingClientRect();
  let best: [number, Node] | undefined;
  for (const n of all) {
    if (n === current) continue;
    const to = n.el.getBoundingClientRect();
    const x = to.left + to.width / 2 - (from.left + from.width / 2);
    const y = to.top + to.height / 2 - (from.top + from.height / 2);
    const along = x * dx + y * dy;
    const across = Math.abs(x * dy - y * dx);
    if (along < 4 || (dx ? across > from.height : false)) continue;
    const score = along + across * 2.5;
    if (!best || score < best[0]) best = [score, n];
  }
  if (best) focus(best[1]);
}

const HANDLERS: Record<number, string[]> = {
  [GamepadButton.OK]: ["onOKButton", "onActivate"],
  [GamepadButton.CANCEL]: ["onCancelButton", "onCancel"],
  [GamepadButton.SECONDARY]: ["onSecondaryButton"],
  [GamepadButton.OPTIONS]: ["onOptionsButton"],
  [GamepadButton.START]: ["onMenuButton"],
};
export function press(button: number) {
  let stopped = false;
  let prevented = false;
  const event: GamepadEvent = { detail: { button }, preventDefault: () => (prevented = true), stopPropagation: () => (stopped = true) };
  const chain = path();
  for (const n of chain) {
    n.props.onButtonDown?.(event);
    if (stopped) return;
  }
  if (DIR[button]) {
    for (const n of chain) {
      n.props.onGamepadDirection?.(event);
      if (stopped) return;
    }
    if (!prevented) nearest(DIR[button]);
    return;
  }
  for (const n of chain) {
    const name = HANDLERS[button]?.find((h) => n.props[h]);
    if (name) return void n.props[name](event);
  }
}

const HINTS: [number, string][] = [
  [GamepadButton.OK, "onOKActionDescription"],
  [GamepadButton.SECONDARY, "onSecondaryActionDescription"],
  [GamepadButton.OPTIONS, "onOptionsActionDescription"],
  [GamepadButton.START, "onMenuActionDescription"],
  [GamepadButton.SELECT, ""],
  [GamepadButton.TRIGGER_RIGHT, ""],
  [GamepadButton.CANCEL, "onCancelActionDescription"],
];
/** Was die Tasten gerade tun; Steam zeigt das unten an. */
export function hints(): [number, string][] {
  const chain = path();
  return HINTS.flatMap(([button, prop]): [number, string][] => {
    for (const n of chain) {
      const text = n.props[prop] ?? n.props.actionDescriptionMap?.[button];
      if (text === null) return [];
      if (typeof text === "string") return [[button, text]];
    }
    return [];
  });
}

const KEEP = /^(data-|id$|title$|role$)/;
export const Focusable = forwardRef<HTMLDivElement, any>(function Focusable(props, ref) {
  const el = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const node = useRef<Node>(undefined as unknown as Node);
  useImperativeHandle(ref, () => el.current!, []);
  useLayoutEffect(() => {
    const element = el.current!;
    node.current = { el: element, props, set: setFocused };
    nodes.set(element, node.current);
    if (props.navRef) props.navRef.current = { TakeFocus: () => take(element) };
    return () => {
      nodes.delete(element);
      if (current === node.current) current = undefined;
    };
  }, []);
  useLayoutEffect(() => {
    node.current.props = props;
    if (props.navRef) props.navRef.current = { TakeFocus: () => take(el.current!) };
    if (current === node.current) moved();
  });
  useEffect(() => {
    if (!props.preferredFocus) return;
    const timer = window.setTimeout(() => !current?.el.isConnected && el.current && take(el.current));
    return () => window.clearTimeout(timer);
  }, []);
  const rest = Object.fromEntries(Object.entries(props).filter(([k]) => KEEP.test(k)));
  return (
    <div
      {...rest}
      ref={el}
      className={[props.className, focused && props.focusClassName, focused && "gpfocus"].filter(Boolean).join(" ") || undefined}
      style={props.style}
      onClick={props.onClick ?? (props.onActivate ? (e) => (e.stopPropagation(), props.onActivate(e)) : undefined)}
    >
      {props.children as ReactNode}
    </div>
  );
});

/* ---------- Steams Navigation ---------- */

interface Location {
  pathname: string;
  search: string;
  state: unknown;
}
const at = (to: any): Location => ({ search: "", state: undefined, ...(typeof to === "string" ? { pathname: to } : to) });
const stack: Location[] = [at("/library/home")];
const routed = new Set<() => void>();
const go = () => {
  current = undefined;
  routed.forEach((f) => f());
};
export const history = {
  get location() {
    return stack[stack.length - 1];
  },
  push: (to: any) => (stack.push(at(to)), go()),
  replace: (to: any) => (stack.splice(-1, 1, at(to)), go()),
  back: () => stack.length > 1 && (stack.pop(), go()),
};
export function useLocation() {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    routed.add(f);
    return () => void routed.delete(f);
  }, []);
  return history.location;
}
export const Navigation = {
  Navigate: (path: string) => history.push(path),
  NavigateBack: () => history.back(),
  NavigateToSteamWeb: () => undefined,
  CloseSideMenus: () => undefined,
};
export const Params = createContext<Record<string, string>>({});
export const useParams = <T,>() => useContext(Params) as T;

const acceptSearch = new Set<() => void>();
export const submitSearch = () => acceptSearch.forEach((f) => f());
const main = {
  m_history: history,
  BrowserWindow: window,
  HeaderStore: { ActivateSearchBox: () => undefined, m_AcceptSearchTextCallbackList: { Register: (f: () => void) => (acceptSearch.add(f), { Unregister: () => acceptSearch.delete(f) }) } },
};
export const Router = { WindowStore: { GamepadUIMainWindowInstance: main }, MainRunningApp: undefined as any, MainRunningAppID: undefined as number | undefined };

/* ---------- Steams Bauteilbaum, nur so weit, wie das Steam-Menü ihn sucht ---------- */

export const menuFiber: { type: any } = { type: () => null };
const fiberRoot = { memoizedProps: { navID: "MainNavMenuContainer" }, return: menuFiber };
export const getReactRoot = () => fiberRoot;
export const findInReactTree = (root: unknown, filter: (n: any) => boolean) => (filter(root) ? root : undefined);

/* ---------- Einstellungen im Schnellmenü; in der Demo nicht zu sehen ---------- */

const Box = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
export const PanelSection = Box;
export const PanelSectionRow = Box;
export const ButtonItem = Box;
export const Field = () => null;
export const TextField = () => null;
export const ToggleField = () => null;
export const Menu = Box;
export const MenuItem = Box;
export const showContextMenu = () => undefined;
export const staticClasses = { Title: "" };
