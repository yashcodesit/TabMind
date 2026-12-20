import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";

const read = path => readFileSync(new URL("../extension/" + path, import.meta.url));
const manifest = JSON.parse(read("manifest.json"));

test("Chrome entry points and PNG sizes match the manifest", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["tabs", "scripting", "storage"]);
  assert.deepEqual(manifest.optional_host_permissions, ["http://*/*", "https://*/*"]);
  assert.equal(manifest.host_permissions, undefined);
  const html = read(manifest.action.default_popup).toString();
  assert.match(html, /src="popup.js"/);
  assert.match(html, /href="popup.css"/);
  assert.ok(read("popup/popup.css").length);
  for (const size of [16, 48, 128]) {
    const png = read(manifest.icons[size]);
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});

test("popup checks the worker on open and recovers after a failed retry", async () => {
  let listener, click;
  const runtime = {
    id: "test",
    getManifest: () => manifest,
    onMessage: { addListener(fn) { listener = fn; } },
    async sendMessage(message) {
      let response;
      listener(message, { id: runtime.id }, value => { response = value; });
      return response;
    }
  };
  const status = { dataset: {} };
  const version = {};
  const button = { addEventListener(event, fn) { if (event === "click") click = fn; } };
  const document = { querySelector: key => ({ "#status": status, "#version": version, "#check": button })[key] };
  runInNewContext(read("background.js").toString(), { chrome: { runtime } });
  runInNewContext(read("popup/worker-check.js").toString(), { chrome: { runtime }, document });
  assert.equal(button.disabled, true);
  await setImmediate();
  assert.equal(status.dataset.state, "ready");
  assert.equal(version.textContent, "v" + manifest.version);
  const send = runtime.sendMessage;
  runtime.sendMessage = async () => { throw new Error("Worker unavailable"); };
  await click();
  assert.equal(status.dataset.state, "error");
  assert.equal(button.disabled, false);
  runtime.sendMessage = send;
  await click();
  assert.equal(status.dataset.state, "ready");
});

import { eligibleTab, listTabs, readPage } from "../extension/services/tabService.js";
const web = { id: 7, url: "https://user:pass@example.org:8080/page?q=private#secret", status: "complete" };

test("only eligible unpinned web pages in the current window are counted", async t => {
  const excluded = ["chrome://settings", "file:///a", "about:blank", "bad",
    "https://chromewebstore.google.com/detail/x", "https://chrome.google.com/webstore/x"];
  t.after(() => delete globalThis.chrome);
  globalThis.chrome = { tabs: { query: async options => {
    assert.deepEqual(options, { currentWindow: true });
    return [web, { ...web, pinned: true }, ...excluded.map(url => ({ ...web, url }))];
  } } };
  const { eligible, skipped } = await listTabs();
  assert.equal(skipped, 7);
  assert.deepEqual(eligible, [{ id: 7, title: "example.org", host: "example.org",
    address: "https://example.org:8080", site: "https://example.org/*", available: true }]);
});

test("no injection without access or into discarded tabs, and failures stay local", async t => {
  t.after(() => delete globalThis.chrome);
  let calls = 0;
  globalThis.chrome = {
    permissions: { contains: async () => false },
    scripting: { executeScript: async () => { calls++; throw Error("closed"); } }
  };
  const tab = eligibleTab(web);
  assert.equal((await readPage(tab)).state, "Title only");
  chrome.permissions.contains = async () => true;
  await readPage(eligibleTab({ ...web, discarded: true }));
  assert.equal(calls, 0);
  assert.equal((await readPage(tab)).state, "Unavailable");
  assert.equal(calls, 1);
  chrome.scripting.executeScript = async () => [{ result: { address: "https://other.example/" } }];
  assert.equal((await readPage(tab)).state, "No response");
  chrome.scripting.executeScript = async () => [{ result: { origin: "https://other.example" } }];
  assert.equal((await readPage(tab)).state, "Navigating");
  chrome.scripting.executeScript = async () => { throw Error("Cannot access https://private.example/"); };
  assert.deepEqual(await readPage(tab), { state: "Restricted" });
});

test("extractor bounds and deduplicates headings and limits descriptions", () => {
  const headings = [" Same text ", "Same    text", ...Array.from({ length: 9 }, (_, i) => i + "a".repeat(150))];
  const document = {
    querySelector: () => ({ content: "d".repeat(500) }),
    querySelectorAll: selector => selector.startsWith("input") ? [] : headings.map(innerText => ({
      innerText, closest: () => null, querySelector: () => null, getClientRects: () => [1]
    }))
  };
  const result = runInNewContext(read("content/content.js").toString(), {
    document, location: new URL(web.url), getComputedStyle: () => ({ visibility: "visible" })
  });
  assert.equal(result.description.length, 320);
  assert.equal(result.headings.length, 6);
  assert.equal(result.headings[0], "Same text");
  assert.equal(result.headings[1].length, 120);
});

test("login gate returns no page text or form values", () => {
  const field = { getClientRects: () => [1], get value() { assert.fail("field value read"); } };
  const document = {
    querySelectorAll: selector => { assert.match(selector, /^input/); return [field]; },
    querySelector: () => assert.fail("metadata read while gated")
  };
  const result = runInNewContext(read("content/content.js").toString(), {
    document, MutationObserver: class { observe() {} }, getComputedStyle: () => ({ visibility: "visible" })
  });
  assert.equal(JSON.stringify(result), '{"paused":true}');
});

test("hide email addresses and URL paths", () => {
  const tab = eligibleTab({ ...web, title: "Profile person@example.com" });
  assert.equal(tab.title, "Profile [redacted]");
  assert.equal(tab.address, "https://example.org:8080");
});

test("automatic scan handles 200 tabs with at most four concurrent injections", async t => {
  const event = () => ({ addListener(callback) { this.fire = callback; } });
  const onAdded = event();
  let active = 0, peak = 0, finished = 0;
  const pages = Array.from({ length: 200 }, (_, id) => ({ ...web, id }));
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  globalThis.chrome = {
    runtime: { onMessage: event(), onStartup: event(), onInstalled: event() },
    tabs: {
      onReplaced: event(), onUpdated: event(), onActivated: event(), onRemoved: event(),
      query: async () => pages, get: async id => pages[id]
    },
    permissions: { onAdded, onRemoved: event(), contains: async () => true },
    scripting: { executeScript: async () => {
      peak = Math.max(peak, ++active);
      await setImmediate();
      active--;
      finished++;
      return [{ result: { origin: "https://example.org:8080", headings: [] } }];
    } }
  };
  await import("../extension/automatic.js");
  await onAdded.fire();
  for (let i = 0; i < 250 && finished < 200; i++) await setImmediate();
  assert.equal(finished, 200);
  assert.equal(peak, 4);
});

test("one scan restores only eligible sleeping tabs without activating them", async t => {
  const { restoreSleeping } = await import("../extension/services/restore.js");
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  const pages = [{}, { pinned: true }, { discarded: false }, { active: true },
    { url: "chrome://settings" }, {}, {}].map((extra, id) =>
      ({ ...web, id, windowId: 10, discarded: true, ...extra }));
  const reloaded = [];
  globalThis.chrome = {
    permissions: { contains: async () => true },
    tabs: {
      query: async ({ windowId }) => pages.filter(tab => tab.windowId === windowId),
      get: async id => {
        if (id === 5) throw Error("closed");
        return pages[id];
      },
      reload: async id => {
        reloaded.push(id);
        pages[id].discarded = false;
      }
    }
  };
  const first = restoreSleeping(10);
  assert.equal(restoreSleeping(10), first);
  assert.deepEqual(await first, { restored: 2 });
  assert.deepEqual(reloaded, [0, 6]);
});

test("repair reloads only an unchanged, unreadable background page", async t => {
  const { recoverFailedRead } = await import("../extension/services/restore.js");
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  const snapshot = { ...web, windowId: 3 };
  let latest = snapshot;
  let allowed = true;
  let calls = 0;
  globalThis.chrome = {
    permissions: { contains: async () => allowed },
    tabs: { get: async () => latest, reload: async () => { calls++; } }
  };
  for (const state of ["Paused", "Cached", "Frozen", "Extracted", "Restricted", "Title only", "Loading", "No metadata"]) {
    await recoverFailedRead(snapshot, { state });
  }
  for (const change of [{ active: true }, { pinned: true }, { audible: true }, { highlighted: true },
    { url: "https://other.example" }, { windowId: 8 }, { discarded: true }]) {
    latest = { ...snapshot, ...change };
    await recoverFailedRead(snapshot, { state: "Timed out" });
  }
  latest = snapshot;
  allowed = false;
  await recoverFailedRead(snapshot, { state: "Frozen" });
  assert.equal(calls, 0);
  allowed = true;
  assert.equal((await recoverFailedRead(snapshot, { state: "No response" })).state, "Reloading");
  assert.equal(calls, 1);
});

import { beginRead, forget, forgetAll, saveMetadata, cachedMetadata } from "../extension/services/metadataCache.js";

function fakeSession(t) {
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  const entries = {};
  globalThis.chrome = {
    permissions: { contains: async () => true },
    storage: { session: {
      get: async name => ({ [name]: entries[name] }),
      set: async values => Object.assign(entries, values),
      remove: async name => delete entries[name],
      clear: async () => { for (const name of Object.keys(entries)) delete entries[name]; }
    } }
  };
  return entries;
}

const sample = { description: "Guide by person@example.org", headings: ["React", "alice@example.org"] };

test("session snapshots are bounded, redacted and scoped to the exact tab and URL", async t => {
  const entries = fakeSession(t);
  const site = eligibleTab(web).site;
  await saveMetadata(web, sample, beginRead(web.id));
  assert.doesNotMatch(JSON.stringify(entries), /@|private|pass|secret|example.org/);
  const cached = await cachedMetadata({ ...web, frozen: true }, site);
  assert.equal(cached.state, "Cached");
  assert.deepEqual(cached.headings, ["React", "[redacted]"]);
  assert.equal(await cachedMetadata({ ...web, id: 9 }, site), null);
  assert.equal(await cachedMetadata({ ...web, url: web.url + "2" }, site), null);
  assert.equal(await cachedMetadata({ ...web, pendingUrl: web.url }, site), null);
  chrome.permissions.contains = async () => false;
  assert.equal(await cachedMetadata(web, site), null);
});

test("invalidation cancels in-flight writes on navigation, closure and permission loss", async t => {
  const entries = fakeSession(t);
  const pending = saveMetadata(web, sample, beginRead(web.id));
  await forget(web.id);
  await pending;
  assert.deepEqual(entries, {});
  await saveMetadata(web, sample, beginRead(web.id));
  assert.equal(Object.keys(entries).length, 1);
  const another = saveMetadata(web, sample, beginRead(web.id));
  await forgetAll();
  await another;
  assert.deepEqual(entries, {});
});

test("a cached discarded tab stays asleep during repair", async t => {
  fakeSession(t);
  const { restoreSleeping } = await import("../extension/services/restore.js");
  const sleeping = { ...web, discarded: true, windowId: 42 };
  await saveMetadata(web, sample, beginRead(web.id));
  let reloads = 0;
  chrome.tabs = { query: async () => [sleeping], get: async () => sleeping, reload: async () => reloads++ };
  await restoreSleeping(42);
  assert.equal(reloads, 0);
});

test("worker reuses a frozen snapshot without injection and clears it on revocation", async t => {
  const entries = fakeSession(t);
  const event = () => ({ addListener(callback) { this.fire = callback; } });
  const onMessage = event();
  chrome.runtime = {
    id: "test", getURL: path => path, onMessage, onInstalled: event(), onStartup: event()
  };
  chrome.tabs = {
    get: async () => ({ ...web, frozen: true }),
    onUpdated: event(), onRemoved: event(), onActivated: event(), onReplaced: event()
  };
  chrome.permissions.onAdded = event();
  chrome.permissions.onRemoved = event();
  await import("../extension/automatic.js?session-test");
  const readFrozen = () => new Promise(resolve => onMessage.fire(
    { type: "READ_PAGE", id: web.id, force: true }, { id: "test", url: "popup/popup.html" }, resolve
  ));
  assert.equal((await readFrozen()).state, "Frozen");
  await saveMetadata(web, sample, beginRead(web.id));
  assert.equal((await readFrozen()).state, "Cached");
  await chrome.permissions.onRemoved.fire();
  assert.deepEqual(entries, {});
  assert.equal((await readFrozen()).state, "Frozen");
});
