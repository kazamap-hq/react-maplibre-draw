import { useContext } from "react";
import type { DrawState, RejectEvent, SelectionSummary } from "@kazamap/draw";
import { DrawLocaleContext } from "./context.js";
import { DEFAULT_HINT_MESSAGES, HintFormatter, type HintMessages } from "./DrawHint.js";
import { DEFAULT_REJECT_MESSAGES, RejectFormatter, type RejectMessages } from "./DrawRejectNotice.js";
import { DEFAULT_SELECTION_MESSAGES, SelectionFormatter, type SelectionMessages } from "./DrawSelectionStatus.js";
import { DEFAULT_SPLIT_CHOICE_MESSAGES, type SplitChoiceMessages } from "./DrawSplitChoice.js";
import { DEFAULT_TOOLBAR_LABELS, type DrawToolbarLabels } from "./parts.js";

// All the wording of the default UI in one place, so another language is one prop (`locale`) or one
// <DrawLocaleProvider>. English and Japanese come with the library. For another language, write the wording as plain
// data (DrawMessages, e.g. loaded from JSON) and make a locale of it with CreateDrawLocale; what it leaves out stays
// English (or the `base` given). For full control, write a DrawLocale of functions (e.g. calling your i18n library)

export type DrawLocale = {
  /** The names of the toolbar and its buttons (accessible names and tooltips) */
  labels: DrawToolbarLabels;
  /** What to do next while drawing (null: no hint) */
  formatHint: (state: DrawState) => string | null;
  /** What is selected */
  formatSelection: (summary: SelectionSummary) => string;
  /** Why something was not accepted */
  formatReject: (e: RejectEvent) => string;
  /** How to keep the pieces of a split (English when left out) */
  splitChoice?: SplitChoiceMessages;
};

/** All the wording as plain data (strings only, so it can be JSON) */
export type DrawMessages = {
  /** The language (a BCP 47 tag such as "en" or "pt-BR"), for its plural rules */
  lang: string;
  labels: DrawToolbarLabels;
  hint: HintMessages;
  selection: SelectionMessages;
  reject: RejectMessages;
  splitChoice: SplitChoiceMessages;
};

/** DrawMessages with any part left out (taken from the base) */
export type DrawMessagesInput = {
  lang?: string;
  labels?: Partial<DrawToolbarLabels>;
  hint?: Partial<HintMessages>;
  selection?: Partial<SelectionMessages>;
  reject?: Partial<RejectMessages>;
  splitChoice?: Partial<SplitChoiceMessages>;
};

export const DRAW_MESSAGES_EN: DrawMessages = {
  lang: "en",
  labels: DEFAULT_TOOLBAR_LABELS,
  hint: DEFAULT_HINT_MESSAGES,
  selection: DEFAULT_SELECTION_MESSAGES,
  reject: DEFAULT_REJECT_MESSAGES,
  splitChoice: DEFAULT_SPLIT_CHOICE_MESSAGES,
};

export const DRAW_MESSAGES_JA: DrawMessages = {
  lang: "ja",
  labels: {
    toolbar: "作図ツール",
    select: "選択・編集",
    point: "点を描く",
    line: "線を描く",
    polygon: "面を描く",
    rectangle: "矩形を描く",
    circle: "円を描く",
    undo: "元に戻す",
    redo: "やり直す",
    delete: "選択したものを削除",
    join: "選んだ線を連結",
    union: "選んだ面を結合",
    subtract: "最初に選んだ面からほかの面を型抜き",
    split: "線で切る（刃を描く）",
    splitSelection: "最初に選んだ形をほかの選んだ形で切る",
    splitConfirm: "刃で切る",
    pickConfirm: "選んだ部分を残す",
    splitPick: "切ったあと残す部分を選ぶ",
    pickCycle: "残す部分を切り替える",
    drawGroup: "描く形を選ぶ",
    operationGroup: "操作を選ぶ",
    snap: "形にスナップ",
    snapHold: "を押している間はスナップしない",
    joinOnSnap: "吸い付いたら結合",
    joinOnSnapHold: "を押したまま離すとその 1 回だけ結合",
    link: "重なった頂点を一緒に動かす",
    boxSelect: "ドラッグで範囲選択",
    boxSelectHold: "+ ドラッグならその 1 回だけ",
  },
  hint: {
    point: "クリックで点を置く",
    lineStart: "クリックで線を描き始める",
    lineNext: "クリックで点を足す · ダブルクリックか Enter で終える · Esc でやめる",
    polygonStart: "クリックで面を描き始める",
    polygonNext: "クリックで点を足す · Esc でやめる",
    polygonFinish: "最初の点のクリック・ダブルクリック・Enter で終える · Esc でやめる",
    rectangleStart: "クリックで角を置く",
    rectangleNext: "向かいの角をクリック · Esc でやめる",
    circleStart: "クリックで中心を置く",
    circleNext: "円周にしたい位置をクリック · Esc でやめる",
    boxSelect: "ドラッグで囲んだものを選択に追加 · この間は地図をドラッグで動かせません",
    splitStart: "切るものを横切る線を描く（選んだ形か、線が横切る形すべて）",
    splitNext: "クリックで点を足す · ダブルクリックか Enter で刃を終える · Esc でやめる",
    splitBlades: "刃を描き足す・ドラッグで動かす · Enter か右クリックで切る · Esc で刃を捨てる",
    pick: "部分をクリックで残す／捨てる · Tab で残す部分を切り替える · Enter か右クリックで決める · Esc でやめる",
    splitChoice: "切った部分の残し方を選ぶ · 地図を押すとやめる",
  },
  selection: {
    features: { other: "形 {n}" },
    part: { other: "部分 {n}" },
    ring: { other: "リング {n}" },
    segment: { other: "線分 {n}" },
    vertex: { other: "頂点 {n}" },
    separator: " · ",
  },
  reject: {
    "too-few-vertices": "頂点が足りなくなります（線は 2、リングは 3 つ要ります）",
    "ring-not-closed": "閉じていないリングは編集できません",
    "no-vertices-selected": "線分は消せません。頂点・リング・形を選んでください",
    "not-single-feature": "値が形 1 つなので、形を増やしたり減らしたりできません",
    "no-sketch": "描いている形がありません",
    "self-intersection": "形が自分と交わってしまいます",
    "too-few-lines": "連結する線を 2 本以上選んでください",
    "not-a-line": "連結できるのは線だけです。ほかの形の選択を外してください",
    "too-few-polygons": "面を 2 つ以上選んでください",
    "not-a-polygon": "結合・型抜きできるのは面だけです。ほかの形の選択を外してください",
    "empty-result": "形が何も残りません",
    "degenerate-result": "桁を丸めると、結果のリングが潰れます",
    "operation-failed": "面を結合できませんでした（リングが自分と交わっているかもしれません）",
    "nothing-to-join": "ここには結合できる形がありません（線の端は線と、面は面と結合します）",
    "not-connected": "面どうしが点で触れるだけになります。辺を共有するか重ねてください",
    "not-a-line-end": "そこはもう線の端ではありません",
    "closes-ring": "線が自分に戻って輪になります。別の線の端で終えてください",
    "type-not-allowed": "{type} になってしまい、この値には入れられません",
    "not-splittable": "切れるのは線と面だけです。点の選択を外してください",
    "no-blade": "切るものがありません。刃を描くか、切る形の次に刃にする形を選んでください",
    "invalid-blade": "刃には 2 点以上要ります",
    "blade-crosses-itself": "刃が自分と交わっています",
    "blade-end-enclosed": "刃の端が面の内側で止まっています。面の外まで横切って描いてください",
    "not-crossed": "刃が切るものを横切っていません",
    cancelled: "何も切りませんでした",
    "value-changed": "待っている間に形が変わったので、切りませんでした",
    "nothing-selected": "何も選んでいません",
    busy: "ドラッグを終えるか、操作が終わるのを待ってください",
    destroyed: "作図はもう終わっています",
    "unknown-feature": "選択が形と合っていません",
    "invalid-path": "選択が形と合っていません",
    "invalid-number": "位置が正しくありません",
    "not-geojson": "値が GeoJSON ではありません",
    "unsupported-geometry": "値に編集できないジオメトリがあります",
    "invalid-coordinates": "値の座標が正しくありません",
    "missing-id": "値に id の無い地物があります",
    "duplicate-id": "値に同じ id の地物があります",
    drawTooFewPoints: "点が足りず終えられません（線は 2、面は 3 つ、矩形は広さが要ります）",
    drawNotSingleFeature: "値が形 1 つなので、形を増やせません。その形の中に（穴やマルチの部分として）描いてください",
    splitNotSingleFeature: "値が形 1 つなので、切った部分を別々の形にできません。部分として残すか、残す方を選んでください",
    splitTypeNotAllowed: "残す部分が {type} になり、この値には入れられません。残す部分を減らしてください",
    modeNotAllowed: "この値にはその種類の形を入れられません",
    splitFailed: "形を切れませんでした（リングが自分と交わっているかもしれません）",
    splitNothingKept: "部分を 1 つ以上残してください",
    baseNotGeojson: "背景の形が GeoJSON ではありません",
    baseUnsupportedGeometry: "背景の形に分からない種類のジオメトリがあります",
    baseInvalidCoordinates: "背景の形の座標が正しくありません",
  },
  splitChoice: {
    prompt: "{n} つに切れます：",
    multiBoth: "2 つとも残す",
    multiAll: "{n} つとも残す",
    features: "別々の形にする",
    pick: "残す方を選ぶ",
    cancel: "キャンセル",
  },
};

/** The wording laid over the base, part by part (a part left out, or a key left out of a part, is the base's) */
export function MergeDrawMessages(messages: DrawMessagesInput, base: DrawMessages = DRAW_MESSAGES_EN): DrawMessages {
  return {
    lang: messages.lang ?? base.lang,
    labels: { ...base.labels, ...messages.labels },
    hint: { ...base.hint, ...messages.hint },
    selection: { ...base.selection, ...messages.selection },
    reject: { ...base.reject, ...messages.reject },
    splitChoice: { ...base.splitChoice, ...messages.splitChoice },
  };
}

/** A locale from wording as plain data (e.g. JSON), laid over the base (default English) */
export function CreateDrawLocale(messages: DrawMessagesInput, base: DrawMessages = DRAW_MESSAGES_EN): DrawLocale {
  const m = MergeDrawMessages(messages, base);
  return {
    labels: m.labels,
    formatHint: HintFormatter(m.hint),
    formatSelection: SelectionFormatter(m.selection, m.lang),
    formatReject: RejectFormatter(m.reject),
    splitChoice: m.splitChoice,
  };
}

export const DRAW_LOCALE_EN: DrawLocale = CreateDrawLocale(DRAW_MESSAGES_EN);
export const DRAW_LOCALE_JA: DrawLocale = CreateDrawLocale(DRAW_MESSAGES_JA);

/** The locale of the <DrawLocaleProvider> above (English without one), for wording parts of your own the same way */
export function useDrawLocale(): DrawLocale {
  return useContext(DrawLocaleContext) ?? DRAW_LOCALE_EN;
}
