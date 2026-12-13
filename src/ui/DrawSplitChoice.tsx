import { useContext, useLayoutEffect, useRef, type KeyboardEvent, type ReactElement } from "react";
import type { Draw, DrawState, RejectEvent, SplitChoice } from "@kazamap/draw";
import { DrawLocaleContext } from "./context.js";
import { FormatReject } from "./DrawRejectNotice.js";

// How to keep the pieces of a split (`splitAs: "ask"`): the ways that fit, as buttons, and while the pieces are picked,
// why the ones kept cannot be kept. Built only on `state` (splitChoice, picking) and the draw's public API

/** The wording of the choice (plain strings, so a table can come from JSON). "{n}" is the number of pieces */
export type SplitChoiceMessages = {
  /** Before the ways */
  prompt: string;
  /** `multi` with two pieces */
  multiBoth: string;
  /** `multi` with more pieces */
  multiAll: string;
  features: string;
  pick: string;
  cancel: string;
};

export const DEFAULT_SPLIT_CHOICE_MESSAGES: SplitChoiceMessages = {
  prompt: "Cut into {n} pieces:",
  multiBoth: "Keep both",
  multiAll: "Keep all {n}",
  features: "As separate shapes",
  pick: "Choose what to keep",
  cancel: "Cancel",
};

export type DrawSplitChoiceProps = {
  draw: Draw | null;
  state: DrawState | null;
  /** Default: the locale of <DrawLocaleProvider> (English without one) */
  messages?: SplitChoiceMessages;
  /** The wording of why the pieces kept cannot be kept (default: the locale's) */
  formatReject?: (e: RejectEvent) => string;
  className?: string;
};

const NEXT_KEYS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/**
 * While a split waits for a choice: the ways as buttons (the first takes the focus; arrow keys between them, Enter
 * takes the focused one, Esc cancels), then the focus goes back to the map. While the pieces are picked and the ones
 * kept cannot be kept: why. Renders nothing otherwise
 */
export function DrawSplitChoice({ draw, state, messages, formatReject, className }: DrawSplitChoiceProps): ReactElement | null {
  const locale = useContext(DrawLocaleContext);
  const m = messages ?? locale?.splitChoice ?? DEFAULT_SPLIT_CHOICE_MESSAGES;
  const choice = state?.splitChoice ?? null;
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (choice) el.current?.querySelector("button")?.focus();
  }, [choice]);
  const refused = state?.picking?.refused ?? null;
  if (!choice) {
    if (!refused) return null;
    const format = formatReject ?? locale?.formatReject ?? FormatReject;
    return (
      <div role="status" className={["rmd-pick-refused", className].filter(Boolean).join(" ")}>
        {format({ action: "split", reason: refused.reason, detail: refused.detail })}
      </div>
    );
  }
  const n = String(choice.pieces);
  const Label = (way: SplitChoice) => (way === "multi" ? (choice.pieces === 2 ? m.multiBoth : m.multiAll) : way === "features" ? m.features : m.pick).replaceAll("{n}", n);
  /** Acts, then gives the focus back to the map when it was here (Enter then confirms what is picked) */
  const Act = (act: () => void) => {
    const here = el.current?.contains(document.activeElement) ?? false;
    act();
    if (here) draw?.map.getCanvas().focus();
  };
  const OnKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...(el.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    if (e.key === "Escape") {
      e.preventDefault();
      Act(() => draw?.cancelSplit());
    } else if (e.key in NEXT_KEYS && buttons.length > 0) {
      e.preventDefault();
      const at = buttons.indexOf(e.target as HTMLButtonElement);
      buttons[(Math.max(at, 0) + NEXT_KEYS[e.key]! + buttons.length) % buttons.length]!.focus();
    }
  };
  const prompt = m.prompt.replaceAll("{n}", n);
  return (
    <div ref={el} role="group" aria-label={prompt} className={["rmd-split-choice", className].filter(Boolean).join(" ")} onKeyDown={OnKeyDown}>
      <span className="rmd-split-choice-prompt">{prompt}</span>
      {choice.options.map((way) => (
        <button key={way} type="button" className={`rmd-split-choice-${way}`} onClick={() => Act(() => draw?.chooseSplit(way))}>
          {Label(way)}
        </button>
      ))}
      <button type="button" className="rmd-split-choice-cancel" onClick={() => Act(() => draw?.cancelSplit())}>
        {m.cancel}
      </button>
    </div>
  );
}
