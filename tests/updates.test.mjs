import test from "node:test";
import assert from "node:assert/strict";
import { newer, latestRelease, verifiedZip } from "../extension/services/updates.js";

test("version comparisons are numeric and ignore malformed or older releases", () => {
  assert.ok(newer("1.10.0", "1.9.9"));
  assert.ok(newer("2.0.0.1", "2.0.0"));
  for (const v of ["1.5.9", "1.6.0", "1.6.0.0", "2.0.0-beta", "2.00.0", "2.0.65536", null]) {
    assert.equal(newer(v, "1.6.0"), false);
  }
});

test("release checks ignore remote URLs, omit credentials and reject invalid files", async t => {
  const metadata = { version:"1.7.0", sha256:"0".repeat(64), url:"https://example.org/bad.zip" };
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.body, undefined);
    return url.endsWith(".json") ? Response.json(metadata) : new Response("wrong archive");
  });
  const release = await latestRelease();
  assert.equal(release.url, undefined);
  await assert.rejects(verifiedZip(release), /ZIP mismatch/);
  assert.deepEqual(mock.mock.calls.map(c => c.arguments[0]), [
    "https://tabmind-by-yash.vercel.app/release.json", "https://tabmind-by-yash.vercel.app/TabMind.zip"
  ]);
  metadata.sha256 = "bad";
  await assert.rejects(latestRelease(), /Invalid release/);
});
