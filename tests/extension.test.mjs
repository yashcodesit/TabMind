import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";

const read = path => readFileSync(new URL("../extension/" + path, import.meta.url));
const manifest = JSON.parse(read("manifest.json"));

test("Chrome entry points and PNG sizes match the manifest", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["tabs", "scripting"]);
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
  runInNewContext(read(manifest.background.service_worker).toString(), { chrome: { runtime } });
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
    address: "https://example.org:8080/page", site: "https://example.org/*", available: true }]);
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
  assert.equal((await readPage(tab)).state, "Unavailable");
});

test("extractor bounds and deduplicates headings and limits descriptions", () => {
  const headings = [" Same text ", "Same    text", ...Array.from({ length: 9 }, (_, i) => i + "a".repeat(150))];
  const document = {
    querySelector: () => ({ content: "d".repeat(500) }),
    querySelectorAll: () => headings.map(innerText => ({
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
