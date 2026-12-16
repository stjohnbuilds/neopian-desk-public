import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import { EventEmitter } from "node:events";
import * as domain from "../desktop/domain";
import { emptyTraining, syncTraining } from "../src/core/training";
import { defaultReminders } from "../src/core/timers";
import { Storage } from "../desktop/storage.cjs";
import { BrowserBridge } from "../desktop/browser-bridge.cjs";

test("a paused training script keeps timers and reconciles new observations only when enabled", () => {
  assert.equal(emptyTraining().enabled, false);
  const now = Date.now();
  const snapshot = {
    account: "test_account",
    school: "academy" as const,
    observedAt: now,
    courses: [
      { pet: "test_pet", level: 10, course: "Level", dueAt: now + 3600000 },
    ],
  };
  const off = syncTraining(emptyTraining(), [], [snapshot], now);
  assert.deepEqual(off.state, emptyTraining());
  assert.deepEqual(off.timers, []);
  const on = syncTraining({ ...off.state, enabled: true }, [], [snapshot], now);
  assert.equal(on.timers.length, 1);
  const paused = syncTraining(
    { ...on.state, enabled: false },
    on.timers,
    [],
    now,
  );
  assert.deepEqual(paused.timers, on.timers);
  assert.deepEqual(paused.state.groups, on.state.groups);
});

test("startup resets only the training switch and preserves records and timers on disk", async (t) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "desk-session-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const storage = new Storage(folder, domain);
  await storage.open();
  const saved = {
    ...domain.createInitialState(),
    revision: 1,
    training: { ...emptyTraining(), enabled: true },
    profile: { account: "test_account", pets: ["test_pet"], closetURL: "" },
    legacy: {
      nd_reminders: JSON.stringify({
        ...defaultReminders,
        timers: [
          {
            id: "training-kept",
            title: "Existing training",
            dueAt: Date.now() + 600000,
            url: "https://www.neopets.com/",
          },
        ],
      }),
    },
  };
  await storage.commit(() => saved);
  const reopened = new Storage(folder, domain);
  await reopened.open();
  await reopened.commit(domain.startSession);
  assert.deepEqual(reopened.state, {
    ...saved,
    revision: 2,
    training: { ...saved.training, enabled: false },
  });
  assert.deepEqual(
    JSON.parse(await readFile(path.join(folder, "state.json"), "utf8")),
    reopened.state,
  );
  await reopened.commit(domain.startSession);
  assert.equal(reopened.state.revision, 2);
});

test("browser connection starts off, can stop/restart and retains its pairing key", async (t) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "desk-connection-"));
  t.after(() => rm(folder, { recursive: true, force: true }));
  await writeFile(
    path.join(folder, "bridge-settings.json"),
    '{"enabled":true}',
  );
  const storage = new Storage(folder, domain);
  await storage.open();
  const bridge = new BrowserBridge(storage, domain, () => {}, 0);
  t.after(() => bridge.stop());
  assert.equal(bridge.ready, false);
  assert.equal(bridge.server, null);
  await assert.rejects(bridge.setEnabled(true), /username/);
  assert.equal(bridge.ready, false);
  await storage.commit((s) => ({
    ...s,
    revision: s.revision + 1,
    profile: { ...s.profile, account: "test_account" },
  }));
  await bridge.setEnabled(true);
  const key = await readFile(path.join(folder, "pairing-key"), "utf8");
  const url = `http://127.0.0.1:${bridge.port}/v1/profile`;
  assert.equal(
    (await fetch(url, { headers: { Authorization: `Bearer ${key}` } })).status,
    200,
  );
  await bridge.setEnabled(false);
  assert.equal(bridge.server, null);
  await assert.rejects(fetch(url));
  await bridge.setEnabled(true);
  assert.equal(bridge.key, key);
  await bridge.setEnabled(false);
  const next = new BrowserBridge(storage, domain, () => {}, 0);
  assert.equal(next.ready, false);
  assert.equal(await readFile(path.join(folder, "pairing-key"), "utf8"), key);
});

test("overlay switch stops even when prices need connection, cancels jumping and ignores late output", async () => {
  const children: any[] = [];
  let refreshes = 0;
  const module = { exports: {} as any };
  const source = await readFile(
    new URL("../desktop/overlay.cjs", import.meta.url),
    "utf8",
  );
  vm.runInNewContext(source, {
    module,
    __dirname: "/test/desktop",
    process: { platform: "win32", resourcesPath: "/test" },
    setInterval: () => 0,
    clearInterval() {},
    setTimeout,
    clearTimeout,
    require(name: string) {
      if (name === "node:child_process")
        return {
          spawn() {
            const child: any = new EventEmitter();
            child.stdout = new EventEmitter();
            child.stderr = new EventEmitter();
            child.stdin = { writable: true, write() {} };
            child.kill = () => {
              child.killed = true;
            };
            children.push(child);
            return child;
          },
        };
      if (name === "node:path") return path;
      if (name === "node:fs") return { existsSync: () => true };
      if (name === "node:events") return { EventEmitter };
      if (name === "electron") return { app: { isPackaged: true } };
      if (name === "./domain.cjs") return domain;
      if (name === "./shop-helper-data.json") return { shops: [] };
      throw Error(name);
    },
  });
  const helper = new module.exports.Overlay(
    { state: domain.createInitialState() },
    {
      refresh: () => {
        refreshes++;
      },
      cancel() {},
    },
    () => {},
  );
  assert.equal(helper.status().enabled, false);
  assert.equal(helper.status().autoJump, false);
  await assert.rejects(
    helper.action({ action: "options", autoJump: true }),
    /Shop Helper/,
  );
  await helper.action({ action: "enabled", enabled: true });
  helper.receive({ type: "ready" });
  assert.equal(helper.status().running, true);
  await helper.action({ action: "options", autoJump: true });
  helper.needsConnection = true;
  const batch = { cancelled: false };
  helper.batch = batch;
  await helper.action({ action: "enabled", enabled: false });
  assert.equal(helper.status().running, false);
  assert.equal(helper.status().autoJump, false);
  assert.equal(batch.cancelled, true);
  assert.equal(children[0].killed, true);
  children[0].stdout.emit("data", Buffer.from('{"type":"ready"}\n'));
  assert.equal(helper.status().running, false);
  assert.equal(refreshes, 0);
  await helper.action({ action: "enabled", enabled: true });
  assert.equal(children.length, 2);
  assert.equal(helper.status().autoJump, false);
  children[0].emit("error", Error("Old process stopped"));
  assert.equal(helper.status().enabled, true);
  await helper.action({ action: "options", autoJump: true });
  children[1].emit("exit");
  assert.equal(helper.status().enabled, false);
  assert.equal(helper.status().autoJump, false);
  helper.stop();
});

test("refused prices renew ItemDB access in a hidden window once, then fall back to the connection window", async () => {
  const module = { exports: {} as any };
  const source = await readFile(
    new URL("../desktop/prices.cjs", import.meta.url),
    "utf8",
  );
  const windows: any[] = [];
  const replies: number[] = [];
  let cookie = "old";
  let renewOnLoad = true;
  const reply = (status: number) => ({
    status,
    ok: status === 200,
    text: async () =>
      status === 200
        ? JSON.stringify({ "Test Item": { name: "Test Item" } })
        : "{}",
  });
  class BrowserWindow {
    options: any;
    destroyed = false;
    loads: string[] = [];
    webContents = {
      setAudioMuted() {},
      setWindowOpenHandler() {},
      on() {},
    };
    constructor(options: any) {
      this.options = options;
      windows.push(this);
    }
    loadURL(url: string) {
      this.loads.push(url);
      if (renewOnLoad) setTimeout(() => (cookie = "new-" + windows.length), 10);
      return Promise.resolve();
    }
    isDestroyed() {
      return this.destroyed;
    }
    destroy() {
      this.destroyed = true;
    }
    close() {
      this.destroyed = true;
    }
    show() {}
    setMenu() {}
    on() {}
  }
  vm.runInNewContext(source, {
    module,
    setTimeout,
    clearTimeout,
    AbortController,
    AbortSignal,
    require(name: string) {
      if (name !== "electron") throw Error(name);
      return {
        BrowserWindow,
        Menu: { buildFromTemplate: () => ({}) },
        session: {
          fromPartition: () => ({
            setPermissionRequestHandler() {},
            fetch: async () => reply(replies.shift() ?? 200),
            cookies: { get: async () => (cookie ? [{ value: cookie }] : []) },
          }),
        },
      };
    },
  });
  const prices = new module.exports.Prices();

  replies.push(401, 200);
  const data = await prices.refresh(["Test Item"], false);
  assert.equal(data["Test Item"].name, "Test Item");
  assert.equal(windows.length, 1);
  assert.equal(windows[0].options.show, false);
  assert.deepEqual(windows[0].loads, ["https://itemdb.com.br/"]);
  assert.equal(windows[0].destroyed, true);
  assert.equal(prices.quiet, null);

  // A second refusal soon after does not load the site again; background
  // refreshes report the connection need instead of opening a window.
  replies.push(401);
  await assert.rejects(prices.refresh(["Test Item"], false), (e: any) => {
    assert.equal(e.code, "CONNECTION");
    assert.match(e.message, /Connect to ItemDB/);
    return true;
  });
  assert.equal(windows.length, 1);

  // A deliberate refresh in the same situation opens the visible window.
  replies.push(401);
  const pending = prices.refresh(["Test Item"], true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(windows.length, 2);
  assert.notEqual(windows[1].options.show, false);
  prices.cancel();
  await assert.rejects(pending, /cancelled/);
  assert.equal(windows[1].destroyed, true);

  // When the hidden visit brings no new session, cancelling stops it cleanly.
  prices.lastQuietVisit = 0;
  renewOnLoad = false;
  replies.push(401);
  const waiting = prices.refresh(["Test Item"], false);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(windows.length, 3);
  assert.equal(windows[2].options.show, false);
  prices.cancel();
  await assert.rejects(waiting, /cancelled/);
  assert.equal(windows[2].destroyed, true);
});

test("price tags send only prices checked in the last two days and keep every name recognisable", async () => {
  const module = { exports: {} as any };
  const source = await readFile(
    new URL("../desktop/overlay.cjs", import.meta.url),
    "utf8",
  );
  vm.runInNewContext(source, {
    module,
    __dirname: "/test/desktop",
    process: { platform: "win32", resourcesPath: "/test" },
    setInterval: () => 0,
    clearInterval() {},
    setTimeout,
    clearTimeout,
    require(name: string) {
      if (name === "node:child_process") return { spawn() {} };
      if (name === "node:path") return path;
      if (name === "node:fs") return { existsSync: () => true };
      if (name === "node:events") return { EventEmitter };
      if (name === "electron") return { app: { isPackaged: true } };
      if (name === "./domain.cjs") return domain;
      if (name === "./shop-helper-data.json")
        return {
          shops: [
            {
              items: [
                {
                  name: "Built-in Item",
                  estimatedValue: 93000,
                  priceDate: "2026-09-07",
                  flags: [],
                  watched: false,
                },
                {
                  name: "Fresh Item",
                  estimatedValue: 50000,
                  priceDate: "2026-09-07",
                  flags: [],
                  watched: false,
                },
              ],
            },
          ],
        };
      throw Error(name);
    },
  });
  const now = Date.parse("2026-12-16T12:00:00Z");
  const hours = (h: number) => new Date(now - h * 3600000).toISOString();
  const estimates = {
    version: 1,
    items: {
      "Fresh Item": {
        value: 3800,
        priceDate: hours(5),
        checkedAt: hours(1),
        attemptedAt: hours(1),
      },
      "Two Day Item": {
        value: 7000,
        priceDate: hours(40),
        checkedAt: hours(47),
        attemptedAt: hours(47),
      },
      "Old Item": {
        value: 120000,
        priceDate: hours(80),
        checkedAt: hours(72),
        attemptedAt: hours(72),
      },
      "Future Item": {
        value: 9000,
        priceDate: hours(1),
        checkedAt: hours(-5),
        attemptedAt: hours(-5),
      },
      "Never Priced": { attemptedAt: hours(1), error: "No price." },
    },
  };
  const state = {
    ...domain.createInitialState(),
    legacy: { [domain.estimateKey]: JSON.stringify(estimates) },
  };
  const helper = new module.exports.Overlay({ state }, {}, () => {});
  const rows = Object.fromEntries(
    helper.priceRows(now).map((r: any) => [r.name, r]),
  );
  assert.deepEqual(Object.keys(rows).sort(), [
    "Built-in Item",
    "Fresh Item",
    "Future Item",
    "Never Priced",
    "Old Item",
    "Two Day Item",
  ]);
  assert.equal(rows["Built-in Item"].estimatedValue, null);
  assert.equal(rows["Fresh Item"].estimatedValue, 3800);
  assert.equal(rows["Two Day Item"].estimatedValue, 7000);
  assert.equal(rows["Old Item"].estimatedValue, null);
  assert.equal(rows["Future Item"].estimatedValue, null);
  assert.equal(rows["Never Priced"].estimatedValue, null);
  for (const row of Object.values(rows) as any[])
    if (row.estimatedValue === null) {
      assert.equal(row.priceDate, "");
      assert.equal(row.flags.length, 0);
    }
});

test("collection pages check their items through the shared price store and get plain reasons back", async () => {
  const module = { exports: {} as any };
  const source = await readFile(
    new URL("../desktop/overlay.cjs", import.meta.url),
    "utf8",
  );
  vm.runInNewContext(source, {
    module,
    __dirname: "/test/desktop",
    process: { platform: "win32", resourcesPath: "/test" },
    setInterval: () => 0,
    clearInterval() {},
    setTimeout,
    clearTimeout,
    require(name: string) {
      if (name === "node:child_process") return { spawn() {} };
      if (name === "node:path") return path;
      if (name === "node:fs") return { existsSync: () => true };
      if (name === "node:events") return { EventEmitter };
      if (name === "electron") return { app: { isPackaged: true } };
      if (name === "./domain.cjs") return domain;
      if (name === "./shop-helper-data.json") return { shops: [] };
      throw Error(name);
    },
  });
  const storage = {
    state: domain.createInitialState(),
    async commit(change: (old: any) => any) {
      this.state = change(this.state);
      return this.state;
    },
  };
  let reply: () => Promise<unknown> = async () => ({
    "Stamp A": {
      name: "Stamp A",
      type: "np",
      price: { value: 3800, addedAt: "2026-12-15T09:00:00Z", inflated: false },
    },
    "Stamp B": {
      name: "Stamp B",
      type: "np",
      price: { value: null, addedAt: null, inflated: false },
    },
  });
  const asked: [string[], boolean][] = [];
  const prices = {
    pending: null as unknown,
    refresh: (names: string[], interactive: boolean) => {
      asked.push([names, interactive]);
      return reply();
    },
  };
  const published: string[] = [];
  const helper = new module.exports.Overlay(storage, prices, (name: string) =>
    published.push(name),
  );
  const result = await helper.checkPrices(["Stamp A", "Stamp B"], false);
  assert.equal(result.ok, true);
  assert.deepEqual(asked, [[["Stamp A", "Stamp B"], false]]);
  const saved = domain.readEstimates(storage.state.legacy).items;
  assert.equal(saved["Stamp A"].value, 3800);
  assert.ok(saved["Stamp A"].checkedAt);
  assert.equal(saved["Stamp B"].value, undefined);
  assert.match(saved["Stamp B"].error!, /no usable NP price/);
  assert.ok(published.includes("desk-state"));
  reply = async () => {
    throw Object.assign(Error("ItemDB needs a quick visit."), {
      code: "CONNECTION",
    });
  };
  assert.equal(
    (await helper.checkPrices(["Stamp C"], false)).reason,
    "connect",
  );
  reply = async () => {
    throw Error("ItemDB has limited requests. Try again later.");
  };
  assert.equal((await helper.checkPrices(["Stamp C"], false)).reason, "later");
  prices.pending = {};
  assert.equal((await helper.checkPrices(["Stamp C"], true)).reason, "busy");
  assert.equal(asked.length, 3, "A busy price store is not asked again");
  await assert.rejects(helper.checkPrices([], false), /Invalid item names/);
  await assert.rejects(
    helper.checkPrices(["Stamp\nC"], false),
    /Invalid item names/,
  );
});

test("every desktop request the app handles is allowed through the page bridge", async () => {
  const main = await readFile(
    new URL("../desktop/main.cjs", import.meta.url),
    "utf8",
  );
  const preload = await readFile(
    new URL("../desktop/preload.cjs", import.meta.url),
    "utf8",
  );
  const handler = main.slice(
    main.indexOf('ipcMain.handle("desk-request"'),
    main.indexOf('ipcMain.handle("desk-channel"'),
  );
  const handled = [...handler.matchAll(/case "([A-Za-z]+)":/g)].map(
    (m) => m[1],
  );
  const list = preload.slice(
    preload.indexOf("const actions"),
    preload.indexOf("const channels"),
  );
  const allowed = [...list.matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1]);
  assert.ok(handled.includes("collectionPrices"));
  assert.deepEqual([...allowed].sort(), [...handled].sort());
});
