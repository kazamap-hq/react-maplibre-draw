import {
  Children,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";

// Buttons shown as one, as the tool groups of drawing apps: the group shows the button in use (pressed), else the one
// picked last, and acts as it; the others fly out beside the toolbar from the small triangle in its corner, a long
// press or a right click. Each child is one button (a part or a <DrawButton>). Works inside <DrawToolbar> or anywhere

export type DrawToolGroupProps = {
  /** The group's name: of the triangle that opens it (also its tooltip) and of the buttons that fly out */
  label: string;
  /** The buttons, one per child. A single child is shown as it is, with nothing to open */
  children: ReactNode;
  className?: string;
};

/** How long a press on the group's button opens it */
const LONG_PRESS_MS = 400;

export function DrawToolGroup({ label, children, className }: DrawToolGroupProps): ReactElement | null {
  const items = Children.toArray(children);
  const [open, setOpen] = useState(false);
  /** The button picked (or pressed) last */
  const [last, setLast] = useState(0);
  /** The button the group shows and acts as */
  const [shown, setShown] = useState(0);
  const el = useRef<HTMLDivElement>(null);
  const flyout = useRef<HTMLDivElement>(null);
  const id = useId();
  /** Where the focus goes after the next render (opening or picking moves it, so it is not left on a hidden button) */
  const focus = useRef<"item" | "main" | "toggle" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** A long press opened the group: the click that ends it does not act */
  const held = useRef(false);
  const Items = () => [...(flyout.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
  const Main = () => el.current?.querySelector<HTMLButtonElement>("button") ?? null;

  // Read from the buttons themselves (any button can be in a group): show the pressed one (a mode set from outside,
  // too), else the one picked last, or else the first available one while that one is unavailable
  useLayoutEffect(() => {
    const buttons = Items();
    const usable = (i: number) => buttons[i] !== undefined && buttons[i].getAttribute("aria-disabled") !== "true";
    const pressed = buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true");
    const first = buttons.findIndex((_, i) => usable(i));
    if (pressed >= 0 && pressed !== last) setLast(pressed);
    const next = pressed >= 0 ? pressed : usable(last) || first < 0 ? last : first;
    if (next !== shown) setShown(next);
    const to = focus.current;
    focus.current = null;
    if (to === "item") buttons[next]?.focus();
    else if (to === "main") Main()?.focus();
    else if (to === "toggle") el.current?.querySelector<HTMLButtonElement>(".rmd-group-toggle")?.focus();
  });

  // Closed by pressing anywhere else
  useEffect(() => {
    if (!open) return;
    const OnDown = (e: PointerEvent) => {
      if (!el.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", OnDown, true);
    return () => document.removeEventListener("pointerdown", OnDown, true);
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (items.length === 0) return null;
  if (items.length === 1) return <>{items[0]}</>;

  const Open = () => {
    focus.current = "item";
    setOpen(true);
  };
  const IsMain = (target: EventTarget) => Main()?.contains(target as Node) ?? false;
  const OnPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    held.current = false;
    if (e.button !== 0 || !IsMain(e.target)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      held.current = true;
      Open();
    }, LONG_PRESS_MS);
  };
  const OnPointerEnd = () => clearTimeout(timer.current);
  const OnClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (!held.current || !IsMain(e.target)) return;
    held.current = false;
    e.stopPropagation();
  };
  const OnContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    if (!IsMain(e.target)) return;
    e.preventDefault();
    Open();
  };
  const OnKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    focus.current = "toggle";
    setOpen(false);
  };
  /** A button picked from the flyout: it has done its own click; the group now shows it */
  const OnPick = (e: MouseEvent<HTMLDivElement>) => {
    const button = (e.target as Element).closest("button");
    const i = Items().indexOf(button as HTMLButtonElement);
    if (i < 0 || button!.getAttribute("aria-disabled") === "true") return;
    setLast(i);
    setShown(i);
    focus.current = "main";
    setOpen(false);
  };

  return (
    <div
      ref={el}
      className={["rmd-group", className].filter(Boolean).join(" ")}
      onPointerDown={OnPointerDown}
      onPointerUp={OnPointerEnd}
      onPointerLeave={OnPointerEnd}
      onPointerCancel={OnPointerEnd}
      onClickCapture={OnClickCapture}
      onContextMenu={OnContextMenu}
      onKeyDown={OnKeyDown}
    >
      {items[Math.min(shown, items.length - 1)]}
      <button
        type="button"
        className="rmd-group-toggle"
        title={label}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? setOpen(false) : Open())}
      />
      <div ref={flyout} id={id} role="group" aria-label={label} className="rmd-flyout" hidden={!open} onClick={OnPick}>
        {items}
      </div>
    </div>
  );
}
