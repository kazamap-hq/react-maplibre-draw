// Key hints of the toolbar buttons: the keys the draw itself handles (@kazamap/draw's `keyboard` option), written the
// way the platform writes them ("⇧⌘Z" on macOS, "Ctrl+Shift+Z" elsewhere)

/**
 * A key combination: modifiers then a key, as `KeyboardEvent.key` names it. "Mod" is Cmd on macOS and Ctrl elsewhere
 * (the draw takes either). Several alternatives go in an array of combinations
 */
export type DrawShortcut = readonly string[];

/** The keys of the toolbar's own buttons that the draw handles. The one written first is shown in the tooltip */
export type DrawShortcuts = Record<"undo" | "redo" | "delete" | "confirm" | "cycle", readonly DrawShortcut[]>;

/** The keys the draw handles for the toolbar's buttons (the Delete key of a Mac keyboard is Backspace, so it comes first there) */
export function DrawShortcutsFor(mac = IsMac()): DrawShortcuts {
  return {
    undo: [["Mod", "z"]],
    redo: [["Mod", "Shift", "z"]],
    delete: mac ? [["Backspace"], ["Delete"]] : [["Delete"], ["Backspace"]],
    confirm: [["Enter"]],
    cycle: [["Tab"]],
  };
}

/** Whether keys are written the macOS way; false where there is no navigator (server rendering) */
export function IsMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform ?? "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

const MAC: Record<string, string> = { Mod: "⌘", Shift: "⇧", Alt: "⌥", Control: "⌃", Backspace: "⌫", Delete: "⌦", Enter: "↩", Escape: "esc" };
const OTHER: Record<string, string> = { Mod: "Ctrl", Control: "Ctrl", Delete: "Del", Escape: "Esc" };
// macOS writes the modifiers in this order, whatever order they are given in
const MAC_ORDER = ["Control", "Alt", "Shift", "Mod"];

const KeyText = (key: string, names: Record<string, string>) => names[key] ?? (key.length === 1 ? key.toUpperCase() : key);

/** One combination as text: "⇧⌘Z" on macOS, "Ctrl+Shift+Z" elsewhere */
export function FormatShortcut(combo: DrawShortcut, mac = IsMac()): string {
  if (!mac) return combo.map((k) => KeyText(k, OTHER)).join("+");
  const mods = combo.slice(0, -1).sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b));
  return [...mods, combo[combo.length - 1] ?? ""].map((k) => KeyText(k, MAC)).join("");
}

/** The value of `aria-keyshortcuts` (WAI-ARIA: "Meta+Shift+Z", alternatives separated by spaces) */
export function AriaShortcuts(combos: readonly DrawShortcut[], mac = IsMac()): string {
  const Name = (k: string) => (k === "Mod" ? (mac ? "Meta" : "Control") : k.length === 1 ? k.toUpperCase() : k);
  return combos.map((c) => c.map(Name).join("+")).join(" ");
}

/** A label with its key hint, for the tooltip: "Undo (⌘Z)". The first combination is shown */
export function WithShortcut(label: string, combos: readonly DrawShortcut[] | undefined, mac = IsMac()): string {
  const first = combos?.[0];
  return first ? `${label} (${FormatShortcut(first, mac)})` : label;
}
