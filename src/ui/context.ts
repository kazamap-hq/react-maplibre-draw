import { createContext, createElement, type ReactElement, type ReactNode } from "react";
import type { DrawLocale } from "./locales.js";

// The locale for every part below, set once (e.g. at the root of the app) in place of a prop on each. Kept apart from
// locales.ts, which imports the parts: this file knows the DrawLocale type only

/** null: no <DrawLocaleProvider> above (each part falls back to its English wording) */
export const DrawLocaleContext = createContext<DrawLocale | null>(null);

export type DrawLocaleProviderProps = {
  locale: DrawLocale;
  children?: ReactNode;
};

/** All the parts below (<MapLibreDraw>, <DrawToolbar>, <DrawHint>, …) speak this locale, unless given one of their own */
export function DrawLocaleProvider({ locale, children }: DrawLocaleProviderProps): ReactElement {
  return createElement(DrawLocaleContext.Provider, { value: locale }, children);
}
