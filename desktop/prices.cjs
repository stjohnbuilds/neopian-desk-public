const { BrowserWindow, Menu, session } = require("electron");
const SITE = "https://itemdb.com.br/";
// Rule is: ItemDB answers desktop apps only after a recent ordinary visit to its
// site in the same browser session. When it refuses, Desk renews that visit in a
// hidden window and asks once more; the visible connection window opens only if
// the hidden visit fails. Hidden visits stay at most one per ten minutes so the
// site is never loaded in a loop.
const QUIET_VISIT_GAP = 600000;
const QUIET_VISIT_WAIT = 20000;
const SESSION_COOKIE = "idb-session-id";
class Prices {
  constructor() {
    this.pending = null;
    this.window = null;
    this.quiet = null;
    this.lastQuietVisit = 0;
    this.session = session.fromPartition("persist:itemdb");
    this.session.setPermissionRequestHandler((_w, _p, callback) =>
      callback(false),
    );
  }
  async refresh(names, interactive = true) {
    if (this.pending) throw Error("A price refresh is already running.");
    if (
      !Array.isArray(names) ||
      names.length < 1 ||
      names.length > 500 ||
      new Set(names).size !== names.length ||
      !names.every(
        (n) =>
          typeof n === "string" &&
          n.length > 0 &&
          n.length <= 200 &&
          !/[\x00-\x1f]/.test(n),
      )
    )
      throw Error("Invalid item names.");
    return new Promise((resolve, reject) => {
      this.pending = {
        names,
        interactive,
        resolve,
        reject,
        controller: new AbortController(),
        timer: setTimeout(
          () =>
            this.finish(
              Error("Price refresh timed out. Previous estimates were kept."),
            ),
          540000,
        ),
      };
      void this.fetch();
    });
  }
  async fetch() {
    if (!this.pending || this.fetching) return;
    this.fetching = true;
    const pending = this.pending;
    try {
      const data = {};
      let revisited = false;
      for (let offset = 0; offset < pending.names.length; ) {
        const response = await this.session.fetch(SITE + "api/v1/items/many", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: pending.names.slice(offset, offset + 40),
          }),
          signal: AbortSignal.any([
            AbortSignal.timeout(20000),
            pending.controller.signal,
          ]),
        });
        if ([401, 403].includes(response.status)) {
          if (!revisited && (await this.quietVisit(pending))) {
            revisited = true;
            continue;
          }
          if (this.pending !== pending) return;
          if (pending.interactive) this.connect();
          else
            this.finish(
              Object.assign(
                Error(
                  "ItemDB needs a quick visit before it shares new prices. Choose Connect to ItemDB.",
                ),
                { code: "CONNECTION" },
              ),
            );
          return;
        }
        if (!response.ok)
          throw Error(
            response.status === 429
              ? "ItemDB has limited requests. Try again later."
              : "ItemDB could not return prices.",
          );
        const raw = await response.text();
        if (raw.length > 2000000) throw Error("ItemDB response was too large.");
        Object.assign(data, JSON.parse(raw));
        offset += 40;
      }
      if (this.pending === pending) this.finish(null, data);
    } catch (e) {
      if (this.pending === pending) this.finish(e);
    } finally {
      this.fetching = false;
      if (this.pending && this.pending !== pending) void this.fetch();
    }
  }
  async sessionCookie() {
    const cookies = await this.session.cookies.get({
      url: SITE,
      name: SESSION_COOKIE,
    });
    return cookies[0]?.value || "";
  }
  // Loads the ItemDB home page out of sight and waits for the site to issue a
  // new session. Returns true only when a new session arrived for this refresh.
  async quietVisit(pending) {
    if (Date.now() - this.lastQuietVisit < QUIET_VISIT_GAP) return false;
    this.lastQuietVisit = Date.now();
    const before = await this.sessionCookie();
    const win = new BrowserWindow({
      show: false,
      skipTaskbar: true,
      width: 960,
      height: 720,
      webPreferences: {
        partition: "persist:itemdb",
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    this.quiet = win;
    win.webContents.setAudioMuted(true);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e, url) => {
      if (!url.startsWith(SITE)) e.preventDefault();
    });
    try {
      win.loadURL(SITE).catch(() => {});
      const deadline = Date.now() + QUIET_VISIT_WAIT;
      while (
        Date.now() < deadline &&
        this.pending === pending &&
        !win.isDestroyed()
      ) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const now = await this.sessionCookie();
        if (now && now !== before) return this.pending === pending;
      }
      return false;
    } catch {
      return false;
    } finally {
      if (!win.isDestroyed()) win.destroy();
      if (this.quiet === win) this.quiet = null;
    }
  }
  connect() {
    if (this.window && !this.window.isDestroyed()) {
      this.window.show();
      return;
    }
    this.window = new BrowserWindow({
      title: "Connect to ItemDB — then choose Refresh prices",
      width: 960,
      height: 720,
      webPreferences: {
        partition: "persist:itemdb",
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    const menu = Menu.buildFromTemplate([
      {
        label: "Prices",
        submenu: [
          {
            label: "Refresh prices after connecting",
            click: () => void this.fetch(),
          },
          {
            label: "Reload ItemDB",
            click: () => this.window.loadURL(SITE),
          },
          {
            label: "Cancel",
            click: () => this.finish(Error("Price refresh cancelled.")),
          },
        ],
      },
    ]);
    this.window.setMenu(menu);
    this.window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    this.window.webContents.on("will-navigate", (e, url) => {
      if (!url.startsWith(SITE)) e.preventDefault();
    });
    this.window.on("closed", () => {
      this.window = null;
      if (this.pending) this.finish(Error("Price refresh cancelled."));
    });
    void this.window.loadURL(SITE);
  }
  finish(error, data) {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    p.controller.abort();
    clearTimeout(p.timer);
    if (this.quiet && !this.quiet.isDestroyed()) this.quiet.destroy();
    if (this.window && !this.window.isDestroyed()) this.window.close();
    if (error) p.reject(error);
    else p.resolve(data);
  }
  cancel() {
    this.finish(Error("Price refresh cancelled."));
  }
}
module.exports = { Prices };
