import { optionalEngine } from "../extension/services/optionalEngine.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";

const read = path => readFileSync(new URL("../extension/" + path, import.meta.url));
const manifest = JSON.parse(read("manifest.json"));

import { previewTab, requestPreview, validatePreview } from "../extension/services/preview.js";
import { mergePlans } from "../extension/services/maintenance.js";

test("frozen and discarded generic tabs use local site hints without serializing hosts", async () => {
  const items = ["Frozen", "Sleeping", "Frozen"].map((state, id) => previewTab({
    id, title: "Dashboard", host: id === 2 ? "other.test" : "dashboard.render.com"
  }, { state }));
  assert.doesNotMatch(JSON.stringify(items), /render|other/);
  const data = await requestPreview(items, new AbortController().signal);
  assert.deepEqual(data.groups, [{ name: "dashboard.render.com", tab_ids: [0, 1] }]);
  assert.deepEqual(data.ungrouped_tab_ids, [2]);
});

test("merge keeps original name and routes only eligible LeetCode sites, even when frozen", () => {
  const groups = ["LeetCode (2)", "LeetCode", "LEETCODE", "LeetCode", "LeetCode", "LeetCode"]
    .map((title, id) => ({ id, title, shared: id === 3 }));
  const rows = groups.map(({ id }) => ({ id, index:id, groupId:id, url:"https://leetcode.com/" }));
  rows[4].pendingUrl = "https://example.org";
  rows[5].incognito = true;
  const loose = { groupId:-1, url:"https://www.leetcode.com/problems/x", frozen:true };
  rows.push({ ...loose, id:6 }, { ...loose, id:7, pinned:true }, { ...loose, id:8, incognito:true },
    { ...loose, id:9, url:"https://notleetcode.com" }, { ...loose, id:10, url:"https://leetcode.com.fake.test" });
  const plans = mergePlans(rows, groups);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].target, 1);
  assert.deepEqual(plans[0].ids, [2, 0, 6]);
});

test("preview sends only approved fields and skips paused or changing pages", () => {
  const tab = { id: 4, title: "React me@example.org", address: "https://private.example",
    url: "https://private.example/path" };
  for (const state of ["Paused", "Loading", "Navigating"]) {
    assert.equal(previewTab(tab, { state }), null);
  }
  const titleOnly = { id: 4, title: "React [redacted]" };
  for (const state of ["Frozen", "Sleeping", "Title only", "Restricted"]) {
    assert.deepEqual(previewTab(tab, { state, description: "old" }), titleOnly);
  }
  for (const state of ["Cached", "Extracted"]) {
    const result = { state, savedAt: 1, description: "Guide https://private.example/path",
      headings: ["   ", "test@example.org", "Hooks"], fingerprint: "hidden" };
    assert.deepEqual(previewTab(tab, result), { ...titleOnly, description: "Guide [redacted]",
      headings: ["[redacted]", "Hooks"] });
  }
});

const sampleTabs = [{ id: 1, title: "React" }, { id: 2, title: "2026" }];
const samplePreview = { status: "clustered", selected_k: 1,
  groups: [{ name: "React Development", tab_ids: [1] }], ungrouped_tab_ids: [2] };

test("preview requires every submitted ID exactly once including ungrouped tabs", () => {
  assert.equal(validatePreview(samplePreview, sampleTabs), samplePreview);
  for (const patch of [{ selected_k: 2 }, { groups: [null] }, { ungrouped_tab_ids: [] },
    { ungrouped_tab_ids: [1, 2] }, { ungrouped_tab_ids: [3] }]) {
    assert.throws(() => validatePreview({ ...samplePreview, ...patch }, sampleTabs), /Unexpected preview/);
  }
});

const python = { usePython: true, maxGroups: 10, minSize: 1, projects: [] };

test("default preview works with no server and makes zero network requests", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("unexpected HTTP"));
  const result = await requestPreview(sampleTabs, new AbortController().signal);
  assert.deepEqual(result.groups, []);
  assert.deepEqual(result.ungrouped_tab_ids.slice().sort(), [1, 2]);
  assert.equal(fetch.mock.callCount(), 0);
});

test("opt-in Python preview uses only the fixed loopback endpoint and respects cancellation", async t => {
  const controller = new AbortController();
  t.mock.method(optionalEngine, "authorize", async () => ({}));
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://127.0.0.1:8000/cluster");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), { tabs: sampleTabs });
    controller.abort();
    assert.equal(options.signal.aborted, true);
    throw Error("private details");
  });
  await assert.rejects(requestPreview(sampleTabs, controller.signal, python), /Cannot reach/);
});

test("preview handles invalid JSON, validation errors and a successful retry", async t => {
  t.mock.method(optionalEngine, "authorize", async () => ({}));
  const responses = [new Response("invalid"), new Response("private", { status: 422 }),
    Response.json(samplePreview)];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  const run = () => requestPreview(sampleTabs, new AbortController().signal, python);
  await assert.rejects(run(), /Unexpected preview/);
  await assert.rejects(run(), /rejected this scan/);
  assert.deepEqual(await run(), samplePreview);
});

test("Chrome entry points and PNG sizes match the manifest", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["tabs", "tabGroups", "scripting", "storage", "alarms"]);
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

test("only current, recognized page categories leave the page", () => {
  const readSignal = (title, genre) => runInNewContext(read("content/content.js").toString(), {
    location: new URL(web.url),
    document: {
      title, querySelectorAll: () => [],
      querySelector: selector => {
        if (selector.includes("og:title")) return { content:"New Release" };
        if (selector.includes("genre")) return { content:genre };
        return null;
      }
    }
  }).signal;
  assert.equal(readSignal("New Release - Player", "Music"), "music");
  assert.equal(readSignal("Other page", "Music"), undefined);
  assert.equal(readSignal("New Release - Player", "unknown text"), undefined);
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
    storage: { local: { setAccessLevel: opts => assert.equal(opts.accessLevel, "TRUSTED_CONTEXTS") } },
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

test("sleeping repair stops on permission loss, wakeup or navigation during cache lookup", async t => {
  const { restoreSleeping } = await import("../extension/services/restore.js");
  const previous = globalThis.chrome;
  t.after(() => { globalThis.chrome = previous; });
  const initial = { ...web, windowId: 7, discarded: true };
  for (const change of [null, { discarded: false }, { active: true }, { pinned: true },
    { groupId: 15 }, { pendingUrl: web.url }, { url: "https://new.example/" }]) {
    let allowed = true, latest = initial, calls = 0;
    globalThis.chrome = {
      permissions: { contains: async () => allowed },
      storage: { session: { get: async () => {
        if (change) latest = { ...initial, ...change };
        else allowed = false;
        return {};
      } } },
      tabs: { query: async () => [initial], get: async () => latest,
        reload: async () => { calls++; latest = { ...latest, discarded: false }; } }
    };
    assert.deepEqual(await restoreSleeping(7), { restored: 0 });
    assert.equal(calls, 0);
  }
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
      get: async name => name === null ? { ...entries } : ({ [name]: entries[name] }),
      set: async values => Object.assign(entries, values),
      remove: async names => { for (const name of [names].flat()) delete entries[name]; },
      clear: async () => { for (const name of Object.keys(entries)) delete entries[name]; }
    } }
  };
  return entries;
}

const sample = { description: "Guide by person@example.org", headings: ["React", "alice@example.org"] };

test("private windows are skipped and links are removed before display and caching", async t => {
  assert.equal(eligibleTab({ ...web, incognito: true }), null);
  const text = "Docs https://example.org/?token=secret www.example.org/private";
  assert.equal(eligibleTab({ ...web, title: text }).title, "Docs [redacted] [redacted]");
  const entries = fakeSession(t);
  await saveMetadata(web, { description: text, headings: [text] }, beginRead(web.id));
  assert.doesNotMatch(JSON.stringify(entries), /example.org|secret|private/);
});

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
  chrome.storage.local = { setAccessLevel: opts => assert.equal(opts.accessLevel, "TRUSTED_CONTEXTS") };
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

import { changeGroups, undoKey } from "../extension/services/grouping.js";

const applyPlan = () => changeGroups({ type: "APPLY_GROUPS", windowId: 9, groups: [
  { name: "React", tab_ids: [1, 3] }, { name: "Shopping", tab_ids: [2, 4] }
] });
const undoPlan = () => changeGroups({ type: "UNDO_GROUPS", windowId: 9 });

function fakeWindow(t) {
  const entries = fakeSession(t);
  const rows = [0, 1, 2, 3, 4, 5].map(id => ({
    ...web, id, pinned: id === 0, groupId: id === 5 ? 88 : -1, windowId: 9
  }));
  const options = [];
  let next = 100;
  chrome.tabGroups = { query: async () => options, update: async (id, style) => options.push({ id, ...style }) };
  chrome.tabs = {
    query: async ({ windowId }) => rows.filter(t => t.windowId === windowId),
    get: async id => ({ ...rows.find(t => t.id === id), index: rows.findIndex(t => t.id === id) }),
    group: async ({ tabIds, createProperties }) => {
      assert.equal(createProperties.windowId, 9);
      const members = rows.filter(t => tabIds.includes(t.id));
      const index = rows.indexOf(members[0]);
      for (const member of members) {
        assert.equal(member.groupId, -1);
        assert.equal(member.pinned, false);
        member.groupId = next;
        rows.splice(rows.indexOf(member), 1);
      }
      rows.splice(index, 0, ...members);
      return next++;
    },
    ungroup: async ids => {
      for (const row of rows) if (ids.includes(row.id)) row.groupId = -1;
    },
    move: async (ids, { index }) => {
      for (const id of [ids].flat()) {
        const [row] = rows.splice(rows.findIndex(t => t.id === id), 1);
        assert.ok(!row.pinned && row.groupId === -1);
        rows.splice(index++, 0, row);
      }
    }
  };
  return { entries, rows, options };
}

test("a group created after preview blocks a duplicate without changing Undo", async t => {
  const { entries, options } = fakeWindow(t);
  options.push({ id: 88, title: "react (2)" });
  assert.match((await applyPlan()).text, /already exists/);
  assert.equal(options.length, 1);
  assert.equal(entries[undoKey(9)], undefined);
});

test("native colors and undo restore interleaved order after cache cleanup", async t => {
  const { entries, rows, options } = fakeWindow(t);
  const original = structuredClone(rows);
  assert.equal(eligibleTab(rows[5]), null);
  await applyPlan();
  assert.deepEqual(options, [{ id: 100, title: "React", color: "green" },
    { id: 101, title: "Shopping", color: "purple" }]);
  assert.deepEqual(rows.map(t => t.id), [0, 1, 3, 2, 4, 5]);
  entries["metadata:1"] = {};
  await forgetAll();
  assert.deepEqual(Object.keys(entries), [undoKey(9)]);
  assert.doesNotMatch(JSON.stringify(entries), /React|Shopping|example/);
  await undoPlan();
  assert.deepEqual(rows, original);
  assert.deepEqual(entries, {});
});

test("stale plans fail before grouping pinned, grouped or transferred tabs", async t => {
  const { rows, options } = fakeWindow(t);
  for (const patch of [{ pinned: true }, { groupId: 9 }, { windowId: 42 }]) {
    rows[4] = { ...rows[4], pinned: false, groupId: -1, windowId: 9, ...patch };
    assert.match((await applyPlan()).text, /changed/);
  }
  assert.deepEqual(options, []);
});

test("Undo restores 150 interleaved tabs in bounded moves between anchors", async t => {
  const { rows } = fakeWindow(t);
  const free = Array.from({ length: 150 }, (_, i) => ({ ...rows[1], id: i + 10 }));
  rows.splice(1, 4, ...free);
  const before = structuredClone(rows);
  const groups = [0, 1].map(parity => ({ name: "Set " + parity,
    tab_ids: free.filter(row => row.id % 2 === parity).map(row => row.id) }));
  await changeGroups({ type: "APPLY_GROUPS", windowId: 9, groups });
  const move = chrome.tabs.move;
  let calls = 0;
  chrome.tabs.move = async (ids, target) => {
    assert.ok(Array.isArray(ids) && ids.length <= 64);
    calls++;
    await move(ids, target);
  };
  assert.match((await undoPlan()).text, /restored/);
  assert.ok(calls > 0 && calls <= 3);
  assert.deepEqual(rows, before);
});

test("Undo keeps an existing group inside the restored order", async t => {
  const { rows } = fakeWindow(t);
  rows.splice(2, 0, rows.pop());
  const before = structuredClone(rows);
  await applyPlan();
  assert.match((await undoPlan()).text, /restored/);
  assert.deepEqual(rows, before);
});

test("undo protects manual regrouping and groups with new members", async t => {
  const { rows } = fakeWindow(t);
  await applyPlan();
  rows.find(t => t.id === 1).groupId = 88;
  rows.push({ ...rows.find(t => t.id === 2), id: 20 });
  await undoPlan();
  assert.deepEqual(rows.map(t => t.groupId), [-1, 88, -1, 101, 101, 88, 101]);
});

test("a Chrome failure halfway through leaves a usable undo record", async t => {
  const { rows } = fakeWindow(t);
  const original = structuredClone(rows);
  chrome.tabGroups.update = async () => { throw Error("busy"); };
  assert.match((await applyPlan()).text, /interrupted/);
  await undoPlan();
  assert.deepEqual(rows, original);
});

test("failed session writes roll back native changes", async t => {
  const { rows } = fakeWindow(t);
  const original = structuredClone(rows);
  chrome.storage.session.set = async () => { throw Error("quota"); };
  assert.match((await applyPlan()).text, /Reversed/);
  assert.deepEqual(rows, original);
});

test("expired snapshots are deleted and never returned", async t => {
  const entries = fakeSession(t);
  await saveMetadata(web, sample, beginRead(web.id));
  entries["metadata:" + web.id].savedAt = Date.now() - 1800000;
  assert.equal(await cachedMetadata(web, eligibleTab(web).site), null);
  assert.deepEqual(entries, {});
});

test("undo preserves the previous operation in the same window", async t => {
  const { rows, entries } = fakeWindow(t);
  for (const [name, tab_ids] of [["First", [1, 2]], ["Second", [3, 4]]]) {
    await changeGroups({ type: "APPLY_GROUPS", windowId: 9, groups: [{ name, tab_ids }] });
  }
  await undoPlan();
  assert.ok(rows[1].groupId >= 0);
  assert.equal(rows[3].groupId, -1);
  await undoPlan();
  assert.equal(rows[1].groupId, -1);
  assert.equal(entries[undoKey(9)], undefined);
});

test("strict privacy keeps previews local and generates generic group names", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("no network"));
  const result = await requestPreview(sampleTabs, new AbortController().signal, { ...python, strictPrivacy:true });
  assert.ok(result.groups.length);
  for (const group of result.groups) assert.match(group.name, /^Group [0-9]+$/);
});

test("pairing failure sends no tab data", async t => {
  const entries = fakeSession(t);
  entries.pairing = "1".repeat(64);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ ticket: "a".repeat(64), proof:"invalid" }));
  await assert.rejects(requestPreview(sampleTabs, new AbortController().signal, python), /pairing failed/);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.ok(url.startsWith("http://127.0.0.1:8000/pair?nonce="));
  assert.equal(options.body, undefined);
  assert.ok(!url.includes(entries.pairing));
});

test("titles mask labeled secrets and long payment-like numbers", () => {
  const title = eligibleTab({ ...web, title:"Report api_key=example 1234 5678 9012 3456" }).title;
  assert.equal(title, "Report [redacted] [redacted]");
});
