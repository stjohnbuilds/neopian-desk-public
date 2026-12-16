import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { parseHTML } from "linkedom";
import type { CollectionItem, CollectionRow } from "../src/core/collections";
import {
  collectionPriceView,
  withSavedPrices,
} from "../src/core/collection-prices";

const now = Date.parse("2026-12-16T12:00:00Z");
const hours = (h: number) => new Date(now - h * 3600000).toISOString();
const item = (name: string, price: number | null): CollectionItem => ({
  id: `stamp:1:${name}`,
  kind: "stamps",
  group: "stamps",
  name,
  image: name,
  album: "Test",
  page: 1,
  position: 1,
  price,
  priceDate: "2026-09-19T00:00:00.000Z",
  priceSource: "ItemDB",
  sourceUrl: "https://itemdb.com.br",
});

test("only a price checked in the last two days counts as current", () => {
  const stamp = item("Reginald Christmas Stamp", 93_000);
  assert.deepEqual(
    collectionPriceView(
      stamp,
      {
        value: 3_800,
        priceDate: hours(5),
        checkedAt: hours(1),
        attemptedAt: hours(1),
      },
      "Checked",
      now,
    ),
    { kind: "fresh", price: 3_800, checkedAt: hours(1) },
  );
  const stale = collectionPriceView(
    stamp,
    {
      value: 4_000,
      priceDate: hours(80),
      checkedAt: hours(72),
      attemptedAt: hours(72),
    },
    "Retry",
    now,
  );
  assert.deepEqual(
    stale,
    { kind: "old", price: 4_000, priceDate: hours(80), state: "Retry" },
    "An older saved check is shown as old, with its own date",
  );
  const builtIn = collectionPriceView(stamp, undefined, "Waiting", now);
  assert.equal(builtIn.kind === "old" && builtIn.price, 93_000);
  assert.equal(
    collectionPriceView(
      stamp,
      {
        attemptedAt: hours(1),
        error: "ItemDB has no usable NP price. Previous estimate kept.",
      },
      "Checked",
      now,
    ).kind,
    "none",
  );
  assert.equal(
    collectionPriceView(
      stamp,
      {
        attemptedAt: hours(1),
        error: "ItemDB flagged this estimate. Previous estimate kept.",
      },
      "Checked",
      now,
    ).kind,
    "flagged",
  );
  assert.equal(
    collectionPriceView(
      stamp,
      { attemptedAt: hours(1), error: "ItemDB returned an older estimate." },
      "Checked",
      now,
    ).kind,
    "old",
    "Errors that say nothing about the price leave it marked old",
  );
});

test("totals use fresh prices and count the old ones still to buy", () => {
  const row = (i: CollectionItem, inAlbum = false): CollectionRow => ({
    item: i,
    collected: inAlbum,
    inAlbum,
    purchased: false,
    status: "",
  });
  const result = withSavedPrices(
    [
      row(item("Fresh", 93_000)),
      row(item("Old", 500)),
      row(item("Owned", 700), true),
      row(item("Unknown", null)),
    ],
    {
      version: 1,
      items: {
        Fresh: {
          value: 3_800,
          priceDate: hours(5),
          checkedAt: hours(1),
          attemptedAt: hours(1),
        },
      },
    },
    "Checked",
    now,
  );
  assert.deepEqual(
    result.rows.map((r) => r.item.price),
    [3_800, 500, 700, null],
  );
  assert.equal(result.old, 1);
});

test("the collection page checks the items on screen and marks old prices", async () => {
  const { window, document } = parseHTML(
    '<html><body><div id="root"></div></body></html>',
  );
  Object.assign(globalThis, {
    window,
    document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    MutationObserver: window.MutationObserver,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    cancelAnimationFrame: clearTimeout,
    localStorage: { getItem: () => null, setItem: () => {} },
  });
  Object.defineProperty(document, "oninput", { value: null });
  const { createRoot } = await import("react-dom/client");
  const { createInitialState, restoreBackup, getState } =
    await import("../src/persistence/store");
  const { CollectionTable } = await import("../src/features/CollectionTable");
  await restoreBackup({
    ...createInitialState(),
    legacy: {
      nd_shop_profit_v1: JSON.stringify({
        version: 1,
        sales: [],
        restoredPurchases: [],
      }),
    },
  });
  const asked: { names: string[]; interactive: boolean }[] = [];
  const checked = new Date().toISOString();
  (window as any).deskDesktop = {
    request: async (
      action: string,
      payload: { names: string[]; interactive: boolean },
    ) => {
      if (action !== "collectionPrices") return;
      asked.push(payload);
      if (!payload.interactive) return { ok: false, reason: "connect" };
      const old = getState();
      window.dispatchEvent(
        new window.CustomEvent("desk-state", {
          detail: {
            ...old,
            revision: old.revision + 1,
            legacy: {
              ...old.legacy,
              nd_trade_estimates: JSON.stringify({
                version: 1,
                items: {
                  "Stamp A": {
                    value: 3_800,
                    priceDate: checked,
                    checkedAt: checked,
                    attemptedAt: checked,
                  },
                  "Stamp B": {
                    attemptedAt: checked,
                    error:
                      "ItemDB has no usable NP price. Previous estimate kept.",
                  },
                  "Stamp C": {
                    value: 1_200,
                    priceDate: checked,
                    checkedAt: checked,
                    attemptedAt: checked,
                  },
                },
              }),
            },
          },
        }),
      );
      return { ok: true, updated: 2, failed: 1 };
    },
    channel: async () => {},
    onEvent: () => () => {},
  };
  const items = [
    item("Stamp A", 93_000),
    item("Stamp B", 2_000),
    item("Stamp C", 900),
  ];
  const root = createRoot(document.getElementById("root")!);
  const cell = (name: string) =>
    [...document.querySelectorAll("tr[data-collection-id]")]
      .find((r) => r.getAttribute("data-collection-id") === `stamp:1:${name}`)!
      .querySelector('td[data-label="Estimated price"]')!.textContent!;
  const costs = () => document.querySelector(".collection-costs")!.textContent!;
  const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
  try {
    await act(async () =>
      root.render(
        React.createElement(CollectionTable, {
          kind: "stamps",
          title: "Stamp collection",
          items,
          groups: [["stamps", "Stamps"]],
          catalogueDate: "2026-09-19",
        }),
      ),
    );
    await settle();
    assert.deepEqual(asked[0], {
      names: ["Stamp C", "Stamp B", "Stamp A"],
      interactive: false,
    });
    assert.match(
      cell("Stamp A"),
      /93,000 NP.*Old price · 2026-09-19.*ItemDB needs connecting/,
    );
    assert.match(costs(), /3 of these prices are old/);
    const connect = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Connect to ItemDB",
    );
    assert.ok(connect, "A refused check offers Connect to ItemDB");
    await act(async () => connect.click());
    await settle();
    assert.equal(asked.at(-1)!.interactive, true);
    assert.match(cell("Stamp A"), /3,800 NP/);
    assert.doesNotMatch(cell("Stamp A"), /93,000|Old price/);
    assert.match(cell("Stamp B"), /No price yet/);
    assert.match(cell("Stamp C"), /1,200 NP/);
    assert.doesNotMatch(costs(), /old/);
    assert.equal(
      [...document.querySelectorAll("button")].some(
        (b) => b.textContent === "Connect to ItemDB",
      ),
      false,
    );
  } finally {
    await act(async () => root.unmount());
  }
});
