import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setImmediate } from "node:timers/promises";

const read = path => readFileSync(new URL("../extension/" + path, import.meta.url));
const manifest = JSON.parse(read("manifest.json"));

test("Chrome entry points and PNG sizes match the manifest", () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.permissions, undefined);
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

test("dashboard preview totals match all sample titles", () => {
  const data = runInNewContext(read("popup/sample.js").toString() + "\nsampleGroups");
  assert.equal(data.length, 5);
  const titles = data.flatMap(group => group.titles);
  assert.equal(titles.length, 40);
  assert.equal(new Set(titles).size, 40);
  const html = read(manifest.action.default_popup).toString();
  for (const resource of ["sample.js", "popup.js", "worker-check.js"]) {
    assert.ok(html.includes('src="' + resource + '"'));
    assert.ok(read("popup/" + resource).length);
  }
});
