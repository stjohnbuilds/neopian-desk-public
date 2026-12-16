import type { CollectionItem, CollectionRow } from "./collections";
import type { Estimate, Estimates } from "./trade-estimates";

/**
 * Rule is: a collection price counts as current only when ItemDB checked it in
 * the last two days. Any other figure, including the built-in list, is shown as
 * an old price with its date and the reason it was not replaced, so an
 * out-of-date estimate is never mistaken for today's price. Items ItemDB has
 * not priced yet say so instead of guessing.
 */
export const COLLECTION_PRICE_FRESH_MS = 2 * 86_400_000;

export type PriceView =
  | { kind: "fresh"; price: number; checkedAt: string }
  | { kind: "none"; checkedAt: string }
  | { kind: "flagged"; checkedAt: string }
  | {
      kind: "old";
      price: number | null;
      priceDate: string | null;
      state: string;
    };

const recent = (stamp: string | undefined, now: number) => {
  const at = Date.parse(stamp ?? "");
  return (
    Number.isFinite(at) &&
    now - at <= COLLECTION_PRICE_FRESH_MS &&
    at <= now + 300_000
  );
};

/** `state` says why an old price has not been replaced (see oldPriceReason). */
export function collectionPriceView(
  item: CollectionItem,
  saved: Estimate | undefined,
  state: string,
  now = Date.now(),
): PriceView {
  if (saved?.value !== undefined && recent(saved.checkedAt, now))
    return { kind: "fresh", price: saved.value, checkedAt: saved.checkedAt! };
  if (saved?.error && recent(saved.attemptedAt, now)) {
    if (saved.error.startsWith("ItemDB flagged"))
      return { kind: "flagged", checkedAt: saved.attemptedAt };
    if (
      saved.error.startsWith("ItemDB has no usable NP price") ||
      saved.error.startsWith("No matching ItemDB estimate")
    )
      return { kind: "none", checkedAt: saved.attemptedAt };
  }
  const older = saved?.value !== undefined && saved.priceDate;
  return {
    kind: "old",
    price: older ? saved.value! : item.price,
    priceDate: older ? saved.priceDate! : item.priceDate,
    state,
  };
}

/** The price used for totals and market links: fresh first, else the old figure. */
export function viewPrice(view: PriceView): number | null {
  return view.kind === "fresh" || view.kind === "old" ? view.price : null;
}

/** Plain words for why an old price has not been replaced yet. */
export function oldPriceReason(state: string): string {
  switch (state) {
    case "Loading":
    case "Waiting":
      return "checking ItemDB…";
    case "Connect":
      return "ItemDB needs connecting";
    case "Later":
      return "ItemDB is limiting checks; try later";
    case "Retry":
      return "ItemDB check failed";
    case "Checked":
      return "ItemDB gave no newer price";
    case "Desktop app":
      return "prices are checked in the desktop app";
    default:
      return "not checked recently";
  }
}

/** Rows with each item's current price applied, plus how many of them are old. */
export function withSavedPrices(
  rows: readonly CollectionRow[],
  estimates: Estimates,
  state: string,
  now = Date.now(),
) {
  let old = 0;
  const priced = rows.map((row) => {
    const view = collectionPriceView(
      row.item,
      estimates.items[row.item.name],
      state,
      now,
    );
    if (
      view.kind === "old" &&
      view.price !== null &&
      !row.inAlbum &&
      !row.purchased
    )
      old++;
    return { ...row, item: { ...row.item, price: viewPrice(view) } };
  });
  return { rows: priced, old };
}
