import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Draw, DrawState, RejectEvent } from "@kazamap/draw";
import { DrawToolbar } from "./DrawToolbar.js";
import { DrawToolGroup } from "./DrawToolGroup.js";
import { AriaShortcuts, DrawShortcutsFor, FormatShortcut, IsMac, WithShortcut } from "./keys.js";
import { DrawLocaleProvider } from "./context.js";
import { DrawHint } from "./DrawHint.js";
import { DrawRejectNotice } from "./DrawRejectNotice.js";
import { DrawSelectionStatus } from "./DrawSelectionStatus.js";
import { DrawSplitChoice } from "./DrawSplitChoice.js";
import { CreateDrawLocale, DRAW_LOCALE_EN, DRAW_LOCALE_JA, DRAW_MESSAGES_JA, type DrawMessagesInput } from "./locales.js";
import { DrawBoxSelectButton, DrawButton, DrawModeButton, DrawRedoButton, DrawSeparator, DrawSnapButton, DrawJoinOnSnapButton, DrawUndoButton, useDrawToolbar } from "./parts.js";

// The default UI without a browser: rendered to markup (react-dom/server), so no DOM library is needed. What needs a
// browser (focus, arrow keys, the MapLibre control) is checked in the playground

const STATE: DrawState = {
  mode: "polygon",
  selection: [],
  canUndo: true,
  canRedo: false,
  dragging: false,
  sketchPoints: 0,
  canDelete: false,
  snapping: true,
  joinOnSnap: false,
  boxSelect: false,
  linked: true,
  editShapes: true,
  canJoin: false,
  canUnion: false,
  canSubtract: false,
  canSplit: false,
  splitAs: "ask",
  geometryTypes: null,
  modes: ["static", "select", "point", "line", "polygon", "rectangle", "split"],
  blades: 0,
  splitChoice: null,
  picking: null,
  busy: false,
};
const DRAW = { destroyed: false } as unknown as Draw;

/** The attributes of each button, in order */
function Buttons(html: string): Record<string, string>[] {
  return [...html.matchAll(/<button([^>]*)>/g)].map((m) => Object.fromEntries([...m[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!])));
}

/** The markup without the buttons of closed groups (hidden), as it is seen */
const Shown = (html: string): string => html.replace(/<div[^>]* hidden=""[^>]*>[\s\S]*?<\/div>/g, "");

// The toolbar writes keys for the platform; fix it to a non-macOS one (Node has a navigator of its own)
beforeAll(() => {
  vi.stubGlobal("navigator", { platform: "Linux x86_64" });
});

describe("key hints", () => {
  it("tell macOS from the navigator", () => {
    expect(IsMac()).toBe(false);
    vi.stubGlobal("navigator", { platform: "MacIntel" });
    expect(IsMac()).toBe(true);
    vi.stubGlobal("navigator", { userAgentData: { platform: "macOS" }, platform: "" });
    expect(IsMac()).toBe(true);
    vi.stubGlobal("navigator", { platform: "Linux x86_64" });
  });

  it("are written the platform's way", () => {
    expect(FormatShortcut(["Mod", "Shift", "z"], true)).toBe("⇧⌘Z");
    expect(FormatShortcut(["Shift", "Mod", "z"], true)).toBe("⇧⌘Z"); // macOS order, whatever the given order
    expect(FormatShortcut(["Mod", "Shift", "z"], false)).toBe("Ctrl+Shift+Z");
    expect(FormatShortcut(["Delete"], false)).toBe("Del");
    expect(WithShortcut("Delete", DrawShortcutsFor(true).delete, true)).toBe("Delete (⌫)");
    expect(WithShortcut("Delete", DrawShortcutsFor(false).delete, false)).toBe("Delete (Del)");
    expect(WithShortcut("Undo", undefined)).toBe("Undo");
  });

  it("are given to assistive technology as aria-keyshortcuts", () => {
    expect(AriaShortcuts([["Mod", "Shift", "z"]], true)).toBe("Meta+Shift+Z");
    expect(AriaShortcuts([["Mod", "z"]], false)).toBe("Control+Z");
    expect(AriaShortcuts([["Delete"], ["Backspace"]], false)).toBe("Delete Backspace");
  });
});

describe("DrawToolbar", () => {
  it("names the toolbar and every button; select and the drawing modes, a separator, undo, redo, delete and the operations, a separator, box select, snap and join on snap", () => {
    const html = renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} />);
    expect(html).toMatch(/^<div role="toolbar" aria-label="Drawing tools" aria-orientation="vertical" class="rmd-toolbar rmd-vertical">/);
    expect(html).toContain('<div role="separator" aria-orientation="horizontal" class="rmd-separator">');
    const buttons = Buttons(Shown(html));
    // The drawing modes are one group, showing the first until it knows better (an effect: after rendering)
    expect(buttons.map((b) => b["aria-label"])).toEqual([
      "Select and edit",
      "Draw points",
      "Choose a shape to draw",
      "Undo",
      "Redo",
      "Delete the selection",
      "Join the selected lines",
      "Choose an operation",
      "Select by dragging a rectangle",
      "Snap to shapes",
      "Move shared vertices together",
      "Join what snaps together",
      "Choose the pieces to keep when cutting",
    ]);
    expect(html.match(/role="separator"/g)).toHaveLength(2);
    expect(buttons.map((b) => b["aria-pressed"])).toEqual([
      "false",
      "false",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "false",
      "true",
      "true",
      "false",
      "false",
    ]);
    // Unavailable buttons stay focusable (aria-disabled, not disabled)
    expect(buttons.map((b) => b["aria-disabled"])).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      "true",
      "true",
      "true",
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(Buttons(html).some((b) => "disabled" in b)).toBe(false);
    expect(buttons[3]).toMatchObject({ "aria-keyshortcuts": "Control+Z", title: "Undo (Ctrl+Z)" });
    expect(buttons[8]).toMatchObject({ class: "rmd-button rmd-button-boxSelect", title: "Select by dragging a rectangle (Shift + drag: this once)" });
    expect(buttons[9]).toMatchObject({ title: "Snap to shapes (Alt held: no snapping)" });
    expect(buttons[9]!["aria-keyshortcuts"]).toBeUndefined();
    expect(buttons[10]).toMatchObject({ class: "rmd-button rmd-button-link", title: "Move shared vertices together" });
    expect(buttons[11]).toMatchObject({ class: "rmd-button rmd-button-joinOnSnap", title: "Join what snaps together (Shift held on release: join this once)" });
  });

  it("a group: its button, the triangle that opens it, and all its buttons hidden beside it; one button alone is no group", () => {
    const html = renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} />);
    const group = html.match(/<div class="rmd-group">[\s\S]*?<\/div><\/div>/)![0];
    const buttons = Buttons(group);
    expect(buttons.map((b) => b["aria-label"])).toEqual([
      "Draw points",
      "Choose a shape to draw",
      "Draw points",
      "Draw a line",
      "Draw a polygon",
      "Draw a rectangle",
      "Draw a circle",
    ]);
    expect(buttons[1]).toEqual({
      type: "button",
      class: "rmd-group-toggle",
      title: "Choose a shape to draw",
      "aria-label": "Choose a shape to draw",
      "aria-expanded": "false",
      "aria-controls": expect.any(String),
    });
    expect(group).toMatch(new RegExp(`<div id="${buttons[1]!["aria-controls"]}" role="group" aria-label="Choose a shape to draw" class="rmd-flyout" hidden="">`));
    expect(buttons.slice(2).map((b) => b["aria-pressed"])).toEqual(["false", "false", "true", "false", "false"]);
    expect(html.match(/class="rmd-group"/g)).toHaveLength(2); // the drawing modes, and the operations
    const one = renderToStaticMarkup(
      <DrawToolbar draw={DRAW} state={STATE}>
        <DrawToolGroup label="Lines">
          <DrawModeButton tool="line" />
        </DrawToolGroup>
        <DrawToolGroup label="None">{[]}</DrawToolGroup>
      </DrawToolbar>,
    );
    expect(one).not.toContain("rmd-group");
    expect(Buttons(one).map((b) => b["aria-label"])).toEqual(["Draw a line"]);
  });

  it("enables delete and the operations from the state's canDelete, canJoin, canUnion and canSubtract; everything is unavailable without a draw", () => {
    expect(Buttons(Shown(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={{ ...STATE, canDelete: true }} />)))[5]!["aria-disabled"]).toBeUndefined();
    const join = Buttons(Shown(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={{ ...STATE, canJoin: true }} />)))[6]!;
    expect(join).toMatchObject({ "aria-label": "Join the selected lines", class: "rmd-button rmd-button-join" });
    expect(join["aria-disabled"]).toBeUndefined();
    // The operations' group: join (shown), its triangle, then join, union, subtract, split and split mode hidden beside it
    const operations = (state: DrawState) => Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={state} />)).slice(-11, -5);
    expect(operations({ ...STATE, canUnion: true, canSubtract: true, canSplit: true }).map((b) => [b.class, b["aria-disabled"]])).toEqual([
      ["rmd-group-toggle", undefined],
      ["rmd-button rmd-button-join", "true"],
      ["rmd-button rmd-button-union", undefined],
      ["rmd-button rmd-button-subtract", undefined],
      ["rmd-button rmd-button-splitSelection", undefined],
      ["rmd-button rmd-button-split", undefined],
    ]);
    expect(operations({ ...STATE, canUnion: true }).map((b) => b["aria-disabled"])).toEqual([undefined, "true", undefined, "true", "true", undefined]);
    expect(operations(STATE).map((b) => b["aria-label"])).toEqual([
      "Choose an operation",
      "Join the selected lines",
      "Combine the selected polygons",
      "Subtract the others from the first selected polygon",
      "Cut the first selected shape with the others",
      "Cut with lines (draw blades)",
    ]);
    // The group's triangle still opens it
    // While an operation is worked out (state.busy), every button
    const busy = Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={{ ...STATE, canDelete: true, canUnion: true, busy: true }} />)).filter(
      (b) => b.class !== "rmd-group-toggle",
    );
    expect(busy.every((b) => b["aria-disabled"] === "true")).toBe(true);
    const none = Buttons(renderToStaticMarkup(<DrawToolbar draw={null} state={null} />)).filter((b) => b.class !== "rmd-group-toggle");
    expect(none.every((b) => b["aria-disabled"] === "true")).toBe(true);
    const destroyed = Buttons(renderToStaticMarkup(<DrawToolbar draw={{ destroyed: true } as unknown as Draw} state={STATE} />)).filter((b) => b.class !== "rmd-group-toggle");
    expect(destroyed.every((b) => b["aria-disabled"] === "true")).toBe(true);
  });

  it("horizontal: the separator runs vertically; tools choose the mode buttons and order the drawing ones", () => {
    const html = renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} orientation="horizontal" tools={["rectangle", "select", "line"]} />);
    expect(html).toContain('aria-orientation="horizontal" class="rmd-toolbar rmd-horizontal"');
    expect(html).toContain('<div role="separator" aria-orientation="vertical"');
    expect(Buttons(html).map((b) => b["aria-label"])).toEqual([
      "Select and edit",
      "Draw a rectangle",
      "Choose a shape to draw",
      "Draw a rectangle",
      "Draw a line",
      "Undo",
      "Redo",
      "Delete the selection",
      "Join the selected lines",
      "Choose an operation",
      "Join the selected lines",
      "Combine the selected polygons",
      "Subtract the others from the first selected polygon",
      "Cut the first selected shape with the others",
      "Cut with lines (draw blades)",
      "Select by dragging a rectangle",
      "Snap to shapes",
      "Move shared vertices together",
      "Join what snaps together",
      "Choose the pieces to keep when cutting",
    ]);
    expect(
      Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} tools={["select", "polygon"]} />))
        .map((b) => b["aria-label"])
        .slice(0, 3),
    ).toEqual(["Select and edit", "Draw a polygon", "Undo"]);
    expect(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} tools={[]} />).match(/role="separator"/g)).toHaveLength(1);
  });

  it("labels replace the names, and the Japanese locale names everything", () => {
    const html = renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} labels={{ undo: "Back" }} />);
    expect(Buttons(Shown(html))[3]!["aria-label"]).toBe("Back");
    const ja = Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} labels={DRAW_LOCALE_JA.labels} />));
    expect(ja.map((b) => b["aria-label"])).toEqual([
      "選択・編集",
      "点を描く",
      "描く形を選ぶ",
      "点を描く",
      "線を描く",
      "面を描く",
      "矩形を描く",
      "円を描く",
      "元に戻す",
      "やり直す",
      "選択したものを削除",
      "選んだ線を連結",
      "操作を選ぶ",
      "選んだ線を連結",
      "選んだ面を結合",
      "最初に選んだ面からほかの面を型抜き",
      "最初に選んだ形をほかの選んだ形で切る",
      "線で切る（刃を描く）",
      "ドラッグで範囲選択",
      "形にスナップ",
      "重なった頂点を一緒に動かす",
      "吸い付いたら結合",
      "切ったあと残す部分を選ぶ",
    ]);
    expect(DRAW_LOCALE_JA.labels.operationGroup).toBe("操作を選ぶ");
  });

  it("children replace the default buttons: the parts in any order and buttons of one's own", () => {
    function ModeName() {
      const { state } = useDrawToolbar();
      return <DrawButton label={`Mode: ${state?.mode}`} icon="?" />;
    }
    const html = renderToStaticMarkup(
      <DrawToolbar draw={DRAW} state={STATE}>
        <DrawUndoButton />
        <DrawSeparator />
        <DrawModeButton tool="line" label="Lines" />
        <ModeName />
        <DrawButton label="Save" icon="S" shortcuts={[["Mod", "s"]]} disabled />
      </DrawToolbar>,
    );
    expect(Buttons(html).map((b) => [b["aria-label"], b["aria-disabled"], b.title])).toEqual([
      ["Undo", undefined, "Undo (Ctrl+Z)"],
      ["Lines", undefined, "Lines"],
      ["Mode: polygon", undefined, "Mode: polygon"],
      ["Save", "true", "Save (Ctrl+S)"],
    ]);
  });

  it("the snap button shows state.snapping, and its tooltip tells about Alt", () => {
    const html = renderToStaticMarkup(
      <DrawToolbar draw={DRAW} state={{ ...STATE, snapping: false }} labels={DRAW_LOCALE_JA.labels}>
        <DrawSnapButton />
      </DrawToolbar>,
    );
    expect(Buttons(html)[0]).toMatchObject({ "aria-pressed": "false", "aria-label": "形にスナップ", title: "形にスナップ (Alt を押している間はスナップしない)" });
  });

  it("the join-on-snap button shows state.joinOnSnap, and its tooltip tells about Shift", () => {
    const html = renderToStaticMarkup(
      <DrawToolbar draw={DRAW} state={{ ...STATE, joinOnSnap: true }} labels={DRAW_LOCALE_JA.labels}>
        <DrawJoinOnSnapButton />
      </DrawToolbar>,
    );
    expect(Buttons(html)[0]).toMatchObject({
      "aria-pressed": "true",
      "aria-label": "吸い付いたら結合",
      title: "吸い付いたら結合 (Shift を押したまま離すとその 1 回だけ結合)",
      class: "rmd-button rmd-button-joinOnSnap",
    });
  });

  it("the box-select button shows state.boxSelect, and its tooltip tells about Shift + drag", () => {
    const html = renderToStaticMarkup(
      <DrawToolbar draw={DRAW} state={{ ...STATE, boxSelect: true }} labels={DRAW_LOCALE_JA.labels}>
        <DrawBoxSelectButton />
      </DrawToolbar>,
    );
    expect(Buttons(html)[0]).toMatchObject({
      "aria-pressed": "true",
      "aria-label": "ドラッグで範囲選択",
      title: "ドラッグで範囲選択 (Shift + ドラッグならその 1 回だけ)",
      class: "rmd-button rmd-button-boxSelect",
    });
  });

  it("each part has a class of its own; icons replace some of the default icons", () => {
    const html = renderToStaticMarkup(<DrawToolbar draw={DRAW} state={STATE} tools={["select", "line"]} icons={{ line: <i>L</i>, undo: "U" }} />);
    expect(Buttons(html).map((b) => b.class)).toEqual([
      "rmd-button rmd-button-select",
      "rmd-button rmd-button-line",
      "rmd-button rmd-button-undo",
      "rmd-button rmd-button-redo",
      "rmd-button rmd-button-delete",
      "rmd-button rmd-button-join",
      "rmd-group-toggle",
      "rmd-button rmd-button-join",
      "rmd-button rmd-button-union",
      "rmd-button rmd-button-subtract",
      "rmd-button rmd-button-splitSelection",
      "rmd-button rmd-button-split",
      "rmd-button rmd-button-boxSelect",
      "rmd-button rmd-button-snap",
      "rmd-button rmd-button-link",
      "rmd-button rmd-button-joinOnSnap",
      "rmd-button rmd-button-splitPick",
    ]);
    expect(html).toContain("<i>L</i></button>");
    expect(html).toContain(">U</button>");
    // select, redo, delete, join (twice), union, subtract, split, split mode, box select, snap, link, join on snap and pick keep theirs
    expect(html.match(/<svg/g)).toHaveLength(14);
  });

  it("renderButton draws every button, the parts' and one's own, with the attributes to spread", () => {
    const seen: [string, boolean | undefined, boolean][] = [];
    const html = renderToStaticMarkup(
      <DrawToolbar
        draw={DRAW}
        state={STATE}
        renderButton={({ props, icon, label, pressed, disabled }) => {
          seen.push([label, pressed, disabled]);
          return (
            <button {...props} className={`${props.className} mine`} data-on={pressed}>
              <span>{icon}</span>
            </button>
          );
        }}
      >
        <DrawModeButton tool="polygon" />
        <DrawRedoButton />
        <DrawButton label="Save" icon="S" />
      </DrawToolbar>,
    );
    expect(seen).toEqual([
      ["Draw a polygon", true, false],
      ["Redo", undefined, true],
      ["Save", undefined, false],
    ]);
    expect(Buttons(html)).toEqual([
      { type: "button", class: "rmd-button rmd-button-polygon mine", title: "Draw a polygon", "aria-label": "Draw a polygon", "aria-pressed": "true", "data-on": "true" },
      {
        type: "button",
        class: "rmd-button rmd-button-redo mine",
        title: "Redo (Ctrl+Shift+Z)",
        "aria-label": "Redo",
        "aria-keyshortcuts": "Control+Shift+Z",
        "aria-disabled": "true",
      },
      { type: "button", class: "rmd-button mine", title: "Save", "aria-label": "Save" },
    ]);
    expect(html).toContain("<span>S</span>");
  });

  it("the draw's parts need a toolbar around them; DrawButton and DrawSeparator do not", () => {
    expect(() => renderToStaticMarkup(<DrawUndoButton />)).toThrow(/inside <DrawToolbar>/);
    expect(renderToStaticMarkup(<DrawSeparator />)).toContain('aria-orientation="horizontal"');
    expect(Buttons(renderToStaticMarkup(<DrawButton label="A" icon="a" pressed />))[0]).toMatchObject({ "aria-label": "A", "aria-pressed": "true" });
  });
});

describe("splitting", () => {
  const Labels = (state: DrawState) => Buttons(Shown(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={state} />))).map((b) => [b["aria-label"], b["aria-disabled"]]);

  it("the confirm button is there in split mode (available once a blade is drawn or being drawn) and while picking", () => {
    expect(Labels(STATE).map(([l]) => l)).not.toContain("Cut with the blades");
    const split = { ...STATE, mode: "split" as const };
    expect(Labels(split)).toContainEqual(["Cut with the blades", "true"]);
    expect(Labels({ ...split, blades: 1 })).toContainEqual(["Cut with the blades", undefined]);
    expect(Labels({ ...split, sketchPoints: 2 })).toContainEqual(["Cut with the blades", undefined]);
    // While picking: the confirm button and the mode buttons; the toggles wait (the core's can* flags are false meanwhile)
    const picking = Labels({ ...STATE, picking: { pieces: 2, kept: 1, refused: null }, canUndo: false, canDelete: false });
    expect(picking).toContainEqual(["Keep the pieces picked", undefined]);
    expect(picking).toContainEqual(["Keep another set of pieces", undefined]);
    expect(Labels(STATE).map(([l]) => l)).not.toContain("Keep another set of pieces");
    // Pieces that cannot be kept: the confirm is off
    expect(Labels({ ...STATE, picking: { pieces: 2, kept: 0, refused: { reason: "empty-result" } } })).toContainEqual(["Keep the pieces picked", "true"]);
    expect(picking).toContainEqual(["Select and edit", undefined]);
    expect(picking).toContainEqual(["Undo", "true"]);
    expect(picking).toContainEqual(["Delete the selection", "true"]);
    expect(picking).toContainEqual(["Snap to shapes", "true"]);
    const confirm = Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={{ ...split, blades: 1 }} />)).find((b) => b.class?.includes("rmd-button-confirm"))!;
    expect(confirm).toMatchObject({ title: "Cut with the blades (Enter)", "aria-keyshortcuts": "Enter" });
  });

  it("the pick toggle shows state.splitAs; the split mode button is in the operations' group", () => {
    const pick = (state: DrawState) => Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={state} />)).find((b) => b.class?.includes("rmd-button-splitPick"))!;
    expect(pick(STATE)["aria-pressed"]).toBe("false");
    expect(pick({ ...STATE, splitAs: "pick" })["aria-pressed"]).toBe("true");
    // In split mode the split mode button in the operations' group is pressed (the group then shows it: an effect)
    const all = Buttons(renderToStaticMarkup(<DrawToolbar draw={DRAW} state={{ ...STATE, mode: "split" }} />));
    expect(all.find((b) => b.class === "rmd-button rmd-button-split")).toMatchObject({ "aria-pressed": "true" });
  });

  it("hints for split mode and for picking", () => {
    const hint = (state: DrawState, locale = DRAW_LOCALE_EN) => locale.formatHint(state);
    const split = { ...STATE, mode: "split" as const };
    expect(hint(split)).toMatch(/^Draw a line across/);
    expect(hint({ ...split, sketchPoints: 1 })).toMatch(/finish the blade/);
    expect(hint({ ...split, blades: 2 })).toMatch(/Enter or right click cuts/);
    expect(hint({ ...STATE, picking: { pieces: 2, kept: 2, refused: null } })).toMatch(/^Click a piece.*Tab keeps another set/);
    expect(hint({ ...STATE, splitChoice: { pieces: 2, options: ["multi", "pick"] } })).toMatch(/^Choose how to keep the pieces/);
    expect(hint({ ...STATE, mode: "circle", sketchPoints: 0 })).toBe("Click the centre");
    expect(hint({ ...STATE, mode: "circle", sketchPoints: 1 }, DRAW_LOCALE_JA)).toBe("円周にしたい位置をクリック · Esc でやめる");
    expect(hint({ ...STATE, mode: "select" })).toBeNull();
    expect(hint({ ...STATE, mode: "select", boxSelect: true })).toMatch(/^Drag a rectangle to select what is inside/);
    expect(hint({ ...split, blades: 1 }, DRAW_LOCALE_JA)).toBe("刃を描き足す・ドラッグで動かす · Enter か右クリックで切る · Esc で刃を捨てる");
  });

  it("why a split was refused", () => {
    const r = (reason: RejectEvent["reason"]): RejectEvent => ({ action: "split", reason });
    expect(DRAW_LOCALE_EN.formatReject(r("blade-end-enclosed"))).toMatch(/^A blade ends inside a polygon/);
    expect(DRAW_LOCALE_EN.formatReject(r("operation-failed"))).toMatch(/^The shapes could not be cut/);
    expect(DRAW_LOCALE_EN.formatReject({ action: "unionPolygons", reason: "operation-failed" })).toMatch(/^The polygons could not be combined/);
    expect(DRAW_LOCALE_EN.formatReject(r("empty-result"))).toBe("Keep one piece or more");
    expect(DRAW_LOCALE_JA.formatReject(r("not-crossed"))).toBe("刃が切るものを横切っていません");
    expect(DRAW_LOCALE_JA.formatReject(r("value-changed"))).toBe("待っている間に形が変わったので、切りませんでした");
    // A single shape as the value: worded for the split, for drawing, and for the rest
    expect(DRAW_LOCALE_EN.formatReject(r("not-single-feature"))).toMatch(/^The value is a single shape: the pieces cannot be shapes of their own/);
    expect(DRAW_LOCALE_EN.formatReject({ action: "draw", reason: "not-single-feature" })).toMatch(/^The value is a single shape: draw inside it/);
    expect(DRAW_LOCALE_EN.formatReject({ action: "delete", reason: "not-single-feature" })).toBe("The value is a single shape: it cannot gain or lose a shape");
  });

  it("the choice of how to keep the pieces: the ways that fit as buttons, and why the pieces picked cannot be kept", () => {
    const choice = (pieces: number, locale = DRAW_LOCALE_EN) =>
      renderToStaticMarkup(
        <DrawLocaleProvider locale={locale}>
          <DrawSplitChoice draw={DRAW} state={{ ...STATE, splitChoice: { pieces, options: ["multi", "features", "pick"] } }} />
        </DrawLocaleProvider>,
      );
    const two = choice(2);
    expect(two).toContain('role="group" aria-label="Cut into 2 pieces:"');
    expect(Buttons(two).map((b) => b.class)).toEqual(["rmd-split-choice-multi", "rmd-split-choice-features", "rmd-split-choice-pick", "rmd-split-choice-cancel"]);
    expect(two).toMatch(/>Keep both<.*>As separate shapes<.*>Choose what to keep<.*>Cancel</);
    expect(choice(3)).toContain(">Keep all 3<");
    expect(choice(2, DRAW_LOCALE_JA)).toMatch(/>2 つとも残す<.*>別々の形にする<.*>残す方を選ぶ<.*>キャンセル</);
    expect(renderToStaticMarkup(<DrawSplitChoice draw={DRAW} state={STATE} />)).toBe("");
    const refused = renderToStaticMarkup(
      <DrawSplitChoice
        draw={DRAW}
        state={{ ...STATE, picking: { pieces: 2, kept: 2, refused: { reason: "type-not-allowed", detail: { featureId: "c", type: "MultiPolygon" } } } }}
      />,
    );
    expect(refused).toContain("The pieces kept would make a MultiPolygon, which this value does not take: keep fewer");
  });

  it("the allowed geometry types: the drawing modes not offered are unavailable, and the reasons name the type", () => {
    // All the buttons, the closed group's too
    const labels = Buttons(
      renderToStaticMarkup(<DrawToolbar draw={DRAW} state={{ ...STATE, mode: "select", modes: ["static", "select", "polygon", "rectangle", "split"] }} />),
    ).map((b) => [b["aria-label"], b["aria-disabled"]]);
    expect(labels).toContainEqual(["Draw a line", "true"]);
    expect(labels).toContainEqual(["Draw points", "true"]);
    expect(labels).toContainEqual(["Draw a polygon", undefined]);
    expect(DRAW_LOCALE_EN.formatReject({ action: "unionPolygons", reason: "type-not-allowed", detail: { featureId: "a", type: "MultiPolygon" } })).toBe(
      "That would make a MultiPolygon, which this value does not take",
    );
    expect(DRAW_LOCALE_JA.formatReject({ action: "setMode", reason: "type-not-allowed", detail: { mode: "line" } })).toBe("この値にはその種類の形を入れられません");
    expect(DRAW_LOCALE_JA.formatReject({ action: "joinLines", reason: "closes-ring" })).toBe("線が自分に戻って輪になります。別の線の端で終えてください");
  });
});

describe("locales", () => {
  const reject = (e: Partial<RejectEvent>) => ({ action: "deleteVertices", reason: "too-few-vertices", ...e }) as RejectEvent;
  const summary = { features: 1, feature: 0, part: 0, ring: 1, vertex: 2, segment: 0 };

  it("English is the default", () => {
    expect(DRAW_LOCALE_EN.formatSelection(summary)).toBe("1 shape · 1 ring · 2 vertices");
    expect(DRAW_LOCALE_EN.formatHint({ ...STATE, sketchPoints: 3 })).toMatch(/^Click the first point/);
    expect(DRAW_LOCALE_EN.formatReject(reject({}))).toMatch(/^Too few vertices/);
    expect(DRAW_LOCALE_EN.formatReject(reject({ action: "draw" }))).toMatch(/^Too few points/);
    expect(DRAW_LOCALE_EN.formatReject(reject({ action: "extendLine" }))).toMatch(/^Too few points/);
    expect(DRAW_LOCALE_EN.formatReject(reject({ action: "joinLines", reason: "nothing-to-join" }))).toMatch(/^Nothing to join with here/);
    expect(DRAW_LOCALE_JA.formatReject(reject({ action: "unionPolygons", reason: "not-connected" }))).toBe("面どうしが点で触れるだけになります。辺を共有するか重ねてください");
  });

  it("a base that was not accepted is worded as the base, not the value", () => {
    expect(DRAW_LOCALE_EN.formatReject(reject({ action: "setBase", reason: "invalid-coordinates" }))).toBe("The base shapes have invalid coordinates");
    expect(DRAW_LOCALE_EN.formatReject(reject({ action: "setValue", reason: "invalid-coordinates" }))).toBe("The value has invalid coordinates");
    expect(DRAW_LOCALE_JA.formatReject(reject({ action: "setBase", reason: "not-geojson" }))).toBe("背景の形が GeoJSON ではありません");
    expect(DRAW_LOCALE_JA.formatReject(reject({ action: "setBase", reason: "unsupported-geometry" }))).toBe("背景の形に分からない種類のジオメトリがあります");
  });

  it("Japanese", () => {
    expect(DRAW_LOCALE_JA.formatSelection(summary)).toBe("形 1 · リング 1 · 頂点 2");
    expect(DRAW_LOCALE_JA.formatHint({ ...STATE, mode: "line", sketchPoints: 1 })).toBe("クリックで点を足す · ダブルクリックか Enter で終える · Esc でやめる");
    expect(DRAW_LOCALE_JA.formatHint({ ...STATE, mode: "select" })).toBeNull();
    expect(DRAW_LOCALE_JA.formatReject(reject({ action: "draw" }))).toMatch(/^点が足りず/);
    expect(DRAW_LOCALE_JA.formatReject(reject({ reason: "busy" }))).toBe("ドラッグを終えるか、操作が終わるのを待ってください");
  });

  it("a locale from wording as data (JSON): what it leaves out stays the base's", () => {
    const json: DrawMessagesInput = JSON.parse(
      '{"lang":"fr","labels":{"undo":"Annuler"},"hint":{"point":"Cliquez pour placer un point"},"selection":{"vertex":{"one":"{n} sommet","other":"{n} sommets"}},"reject":{"busy":"Terminez le glissement"}}',
    );
    const fr = CreateDrawLocale(json);
    expect(fr.labels.undo).toBe("Annuler");
    expect(fr.labels.redo).toBe("Redo");
    expect(fr.formatHint({ ...STATE, mode: "point" })).toBe("Cliquez pour placer un point");
    expect(fr.formatHint({ ...STATE, mode: "line" })).toBe("Click to start a line");
    // French plural rules: 0 and 1 are "one"
    expect(fr.formatSelection({ ...summary, vertex: 0, ring: 0 })).toBe("1 shape");
    expect(fr.formatSelection({ ...summary, ring: 0, vertex: 1 })).toBe("1 shape · 1 sommet");
    expect(fr.formatSelection({ ...summary, ring: 0, vertex: 3 })).toBe("1 shape · 3 sommets");
    expect(fr.formatReject(reject({ reason: "busy" }))).toBe("Terminez le glissement");
    expect(CreateDrawLocale({ labels: { undo: "戻す" } }, DRAW_MESSAGES_JA).labels.redo).toBe("やり直す");
  });

  it("<DrawLocaleProvider> gives every part below its locale; a prop of a part still wins", () => {
    const html = renderToStaticMarkup(
      <DrawLocaleProvider locale={DRAW_LOCALE_JA}>
        <DrawToolbar draw={DRAW} state={STATE} labels={{ undo: "Back" }} />
        <DrawHint state={STATE} />
        <DrawSelectionStatus state={{ ...STATE, selection: [{ kind: "feature", featureId: "a", path: [] }] }} />
        <DrawRejectNotice reject={reject({ reason: "busy" })} />
      </DrawLocaleProvider>,
    );
    expect(Buttons(html).map((b) => b["aria-label"])).toContain("選択・編集");
    expect(Buttons(html).map((b) => b["aria-label"])).toContain("Back");
    expect(html).toContain("クリックで面を描き始める");
    expect(html).toContain("形 1");
    expect(html).toContain("ドラッグを終えるか、操作が終わるのを待ってください");
    expect(renderToStaticMarkup(<DrawHint state={STATE} />)).toContain("Click to start a polygon");
  });
});
