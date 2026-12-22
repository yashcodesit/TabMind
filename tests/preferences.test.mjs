import { optionalEngine } from "../extension/services/optionalEngine.js";
import test from "node:test";
import assert from "node:assert/strict";

// Simulate a fresh worker reading saved settings and receiving live edits.
let onChanged;
let session;
globalThis.chrome = {
  storage: {
    local: { get: async () => ({ preferences: { excluded: ["EXAMPLE.org"] } }) },
    onChanged: { addListener(fn) { onChanged = fn; } },
    session: {
      get: async key => ({ [key]: session[key] }),
      set: async values => Object.assign(session, values)
    }
  }
};
const { defaults, excludedHost, preferences: initial, ready, validatePreferences, groupColor } =
  await import("../extension/services/preferences.js");
const { runAuto, autoKey } = await import("../extension/services/automation.js");
const { eligibleTab } = await import("../extension/services/tabService.js");
const { requestPreview } = await import("../extension/services/preview.js");
const { mergePlans } = await import("../extension/services/maintenance.js");
await ready;
const update = value => onChanged({ preferences: { newValue: value } }, "local");

test("startup exclusions match exact hosts and subdomains without blocking similar sites", () => {
  assert.equal(initial.automatic, true);
  assert.equal(initial.usePython, false);
  assert.equal(validatePreferences({ usePython: "true" }).usePython, false);
  assert.equal(validatePreferences({ usePython: true }).usePython, true);
  assert.equal(defaults.automatic, true);
  assert.ok(excludedHost("EXAMPLE.org."));
  assert.ok(excludedHost("mail.example.org"));
  assert.equal(excludedHost("notexample.org"), false);
  assert.equal(eligibleTab({ id: 9, url: "https://mail.example.org" }), null);
  const p = validatePreferences({ excluded: ["https://EXAMPLE.org/private?q=1", "*.example.org"] });
  assert.deepEqual(p.excluded, ["example.org"]);
});

test("fresh profiles automate pairs while saved opt-outs and limits survive upgrades", () => {
  const fresh = validatePreferences();
  assert.deepEqual([fresh.automatic, fresh.autoMerge, fresh.threshold, fresh.minSize], [true,true,2,2]);
  const saved = { ...fresh, automatic:false, autoMerge:false, threshold:6, minSize:1 };
  assert.deepEqual(validatePreferences(saved), saved);
});

test("excluded sites prevent routing and merging whole groups containing those sites", () => {
  update({ autoMerge:true, excluded:["leetcode.com"] });
  const groups = [{ id:1, title:"LeetCode" }, { id:2, title:"LeetCode (2)" }];
  const tabs = [1, 2, -1].map((groupId, id) => ({ id, groupId,
    url: id ? "https://leetcode.com/problems" : "https://example.com" }));
  assert.deepEqual(mergePlans(tabs, groups), []);
  update(defaults);
});

test("reject invalid host, project, size and palette settings", () => {
  for (const patch of [{ excluded: ["ftp://example.org"] }, { excluded: ["two words"] },
    { excluded: ["user:pass@example.com"] }, { projects: ["three word project"] },
    { projects: ["x".repeat(33)] }, { threshold: 1 }, { minSize: 0 }, { maxGroups: 11 },
    { maxGroups: 2.5 }, { palette: [] }]) assert.throws(() => validatePreferences(patch));
});

const pages = Array.from({ length: 5 }, (_, i) => ({
  id: i, windowId: 3, url: "https://site.test/" + i, title: "Page " + i, groupId: -1
}));
const settings = { usePython: true, automatic: true, threshold: 4, minSize: 2, maxGroups: 2,
  projects: ["FlowPilot"], palette: ["blue", "pink"], excluded: ["skip.test"] };
const data = { status: "clustered", selected_k: 2, groups: [
  { name: "FlowPilot", tab_ids: [0, 1, 2] }, { name: "Single", tab_ids: [3] }
], ungrouped_tab_ids: [] };

function windowFixture(t) {
  t.mock.method(optionalEngine, "authorize", async () => ({}));
  session = {};
  update(settings);
  const tabs = structuredClone(pages);
  tabs.push({ ...pages[0], id: 10, url: "https://sub.skip.test" },
    { ...pages[0], id: 11, pinned: true }, { ...pages[0], id: 12, groupId: 88 });
  const applied = [];
  chrome.tabs = {
    query: async () => tabs,
    group: async ({ tabIds }) => { applied.push(tabIds); return 99; }
  };
  chrome.tabGroups = { query: async () => [], update: async (id, style) => applied.push(style) };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(data));
  const read = t.mock.fn(async id => ({ state: id === 4 ? "Paused" : "Title only" }));
  const run = () => runAuto(3, read, new AbortController().signal);
  return { tabs, applied, fetch, read, run };
}

test("manual limits leave undersized groups outside the plan and cycle selected colors", async t => {
  windowFixture(t);
  const result = await requestPreview(pages.slice(0, 4), new AbortController().signal);
  assert.deepEqual(result.ungrouped_tab_ids, [3]);
  assert.equal(result.groups.length, 1);
  assert.deepEqual([0, 1, 2].map(groupColor), ["blue", "pink", "blue"]);
});

test("two related tabs create a group with automatic grouping alone", async t => {
  const { run, tabs, applied } = windowFixture(t);
  update({ automatic:true });
  assert.equal(defaults.threshold, 2);
  tabs.splice(2);
  tabs[0].title = "React components";
  tabs[1].title = "React state";
  await run();
  assert.deepEqual(applied, [[0, 1], { title:"React Development", color:"green" }]);
});

test("weak matches stay out and unrelated tabs cannot fill a minimum size", async t => {
  const { run, tabs, applied } = windowFixture(t);
  update({ automatic:true });
  tabs.splice(2);
  tabs[0].title = "React tutorial";
  tabs[1].title = "Guitar tutorial";
  await run();
  assert.deepEqual(applied, []);
  tabs[0].title = "Flight offers";
  tabs[1].title = "Hotel booking";
  tabs.push({ ...tabs[0], id:2, title:"Shopping cart" });
  update({ automatic:true, minSize:3 });
  await run();
  assert.deepEqual(applied, []);
  update({ automatic:true });
  await run();
  assert.deepEqual(applied, [[0, 1], {title:"Travel", color:"green"}]);
});

test("matching with duplicate merging off leaves same-name groups separate", () => {
  const groups = [{id:8, title:"React"}, {id:9, title:"React (2)"}];
  const tabs = [8,9,-1].map((groupId,id) => ({ ...pages[id], title:"React state", groupId }));
  assert.deepEqual(mergePlans(tabs, groups, new Map(), false), []);
});

test("automatic grouping with legacy preferences works without Python", async t => {
  const { run, fetch, tabs, applied } = windowFixture(t);
  update({ automatic: true, threshold: 4, excluded: ["skip.test"] });
  ["React hooks", "Shopping cart", "React state", "Shopping sale"].forEach((title, i) => tabs[i].title = title);
  await run();
  assert.equal(fetch.mock.callCount(), 0);
  assert.deepEqual(applied.filter(Array.isArray), [[0, 2], [1, 3]]);
});

test("automatic runs skip protected sites before reading and paused tabs before posting", async t => {
  const { read, run, applied, fetch } = windowFixture(t);
  await run();
  assert.deepEqual(read.mock.calls.map(call => call.arguments[0]), [0, 1, 2, 3, 4]);
  const payload = JSON.parse(fetch.mock.calls[0].arguments[1].body);
  assert.deepEqual(payload.tabs.map(tab => tab.id), [0, 1, 2, 3]);
  assert.deepEqual(payload.project_names, ["FlowPilot"]);
  assert.equal(payload.max_groups, 2);
  assert.deepEqual(applied, [[0, 1, 2], { title: "FlowPilot", color: "blue" }]);
});

test("automatic scans respect existing numbered groups in this window", async t => {
  const { run, applied } = windowFixture(t);
  chrome.tabGroups.query = async ({ windowId }) => {
    assert.equal(windowId, 3);
    return [{ title: "FLOWPILOT (2)" }];
  };
  await run();
  assert.deepEqual(applied, []);
});

test("disabled, paused and under-threshold windows do not post", async t => {
  const { run, fetch } = windowFixture(t);
  session[autoKey(3)] = { paused: true };
  await run();
  session = {};
  update({ ...settings, threshold: 5 });
  await run();
  update({ ...settings, automatic:false });
  await run();
  assert.equal(fetch.mock.callCount(), 0);
});

test("navigation or settings changes during clustering invalidate the result", async t => {
  const { run, fetch, tabs, applied } = windowFixture(t);
  fetch.mock.mockImplementationOnce(async () => {
    tabs[0].url = "https://other.test";
    return Response.json(data);
  });
  // Real Chrome returns new tab snapshots from each query.
  chrome.tabs.query = async () => structuredClone(tabs);
  await run();
  fetch.mock.mockImplementationOnce(async () => {
    update(defaults);
    return Response.json(data);
  });
  await run();
  assert.deepEqual(applied, []);
});

test("never-reload matches subdomains without excluding them from previews", async () => {
  const { canReload } = await import("../extension/services/preferences.js");
  update({neverReload:["example.org"]});
  const tab = {id:1, url:"https://app.example.org/"};
  assert.ok(eligibleTab(tab));
  assert.equal(canReload(tab), false);
  assert.equal(canReload({url:"https://notexample.org"}), true);
  update({strictPrivacy:true});
  assert.equal(canReload(tab), false);
  update(defaults);
});
