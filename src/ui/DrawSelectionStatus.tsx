import { useContext, type ReactElement } from "react";
import { SummarizeSelection, type DrawState, type SelectionSummary } from "@kazamap/draw";
import { DrawLocaleContext } from "./context.js";

// What is selected, in a few words ("1 shape · 2 vertices"). Built only on `state` (SummarizeSelection is public)

/** One word with its count: a wording per plural category of the language ("{n}" is the count). `other` is required */
export type PluralMessage = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** The wording of what is selected (plain strings, so a table can come from JSON) */
export type SelectionMessages = {
  features: PluralMessage;
  part: PluralMessage;
  ring: PluralMessage;
  segment: PluralMessage;
  vertex: PluralMessage;
  /** Between the words */
  separator: string;
};

export const DEFAULT_SELECTION_MESSAGES: SelectionMessages = {
  features: { one: "{n} shape", other: "{n} shapes" },
  part: { one: "{n} part", other: "{n} parts" },
  ring: { one: "{n} ring", other: "{n} rings" },
  segment: { one: "{n} segment", other: "{n} segments" },
  vertex: { one: "{n} vertex", other: "{n} vertices" },
  separator: " · ",
};

/** A `format` from a table of wordings. `lang` (a BCP 47 tag) picks the plural category (Intl.PluralRules) */
export function SelectionFormatter(m: SelectionMessages, lang: string): (summary: SelectionSummary) => string {
  const rules = new Intl.PluralRules(lang);
  const Count = (n: number, w: PluralMessage) => (w[rules.select(n)] ?? w.other).replaceAll("{n}", String(n));
  return (s) => {
    const parts = [Count(s.features, m.features)];
    if (s.part > 0) parts.push(Count(s.part, m.part));
    if (s.ring > 0) parts.push(Count(s.ring, m.ring));
    if (s.segment > 0) parts.push(Count(s.segment, m.segment));
    if (s.vertex > 0) parts.push(Count(s.vertex, m.vertex));
    return parts.join(m.separator);
  };
}

/** The default wording (English). Replace it with `format`, or for all the parts at once with <DrawLocaleProvider> */
export const FormatSelection: (summary: SelectionSummary) => string = SelectionFormatter(DEFAULT_SELECTION_MESSAGES, "en");

export type DrawSelectionStatusProps = {
  state: DrawState | null;
  /** Default: the locale of <DrawLocaleProvider> (English without one) */
  format?: (summary: SelectionSummary) => string;
  className?: string;
};

/** Renders nothing while nothing is selected */
export function DrawSelectionStatus({ state, format, className }: DrawSelectionStatusProps): ReactElement | null {
  const locale = useContext(DrawLocaleContext);
  if (!state || state.selection.length === 0) return null;
  return (
    <div role="status" className={["rmd-status", className].filter(Boolean).join(" ")}>
      {(format ?? locale?.formatSelection ?? FormatSelection)(SummarizeSelection(state.selection))}
    </div>
  );
}
