// Disposable Chrome profiles only. Never modify the ZIP or an installed profile.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const puppeteer = require("puppeteer-core");

async function check() {
  const source = process.env.PACK;
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "tm-permissions-"));
  const server = require("node:http").createServer((req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end('<title>Fixture</title><meta name="description" content="Guide person@example.org">' +
      '<form><input type="password" value="dummy-secret"><h2>Form heading</h2></form>' +
      '<h1>Safe heading</h1><h2 contenteditable>Editable heading</h2>');
  });
  let browser;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    browser = await puppeteer.launch({headless:true, pipe:true, enableExtensions:true,
      executablePath:process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe"});
    const site = await browser.newPage();
    const url = "http://127.0.0.1:" + server.address().port + "/";
    await site.goto(url);
    const popup = await browser.newPage();
    const open = async id => {
      await popup.goto("chrome-extension://" + id + "/popup/popup.html");
      await popup.waitForSelector("#refresh:enabled");
    };
    const id = await browser.installExtension(source);
    await open(id);
    assert.deepEqual(await popup.evaluate(async () => (await chrome.permissions.getAll()).origins), []);
    assert.equal(await popup.$eval("#tabs .state", e => e.textContent), "Title only");
    // Simulate prompt outcomes only in this popup. The worker has no host access.
    await popup.evaluate(() => {
      window.calls = [];
      const send = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = (m, ...rest) => {
        window.calls.push(m.type);
        return send(m, ...rest);
      };
      chrome.permissions.request = async ({origins}) => {
        window.requested = origins;
        return false;
      };
    });
    await popup.click("#refresh");
    await popup.waitForFunction(() => document.querySelector("#notice").textContent.includes("declined"));
    assert.deepEqual(await popup.evaluate(() => window.requested), ["http://*/*", "https://*/*"]);
    await popup.waitForSelector("#preview:enabled");
    await popup.evaluate(() => {
      chrome.permissions.request = async () => true;
    });
    await popup.click("#refresh");
    await popup.waitForSelector("#refresh:enabled");
    assert.ok(!await popup.evaluate(() => window.calls.includes("RESTORE_SLEEPING")));
    await popup.evaluate(() => {
      chrome.permissions.getAll = async () => ({origins:["http://127.0.0.1/*"]});
      chrome.permissions.remove = async ({origins}) => { window.removed = origins; return true; };
      window.confirm = () => true;
    });
    await popup.click("#settings");
    await popup.waitForSelector("#revoke", {visible:true});
    assert.ok(await popup.$eval("#reloadPages", e => e.hidden));
    await popup.click("#revoke");
    assert.deepEqual(await popup.evaluate(() => window.removed), ["http://127.0.0.1/*"]);
    console.log("No initial access, simulated denial, grant without repair and single-site removal passed");

    // Exercise real Chrome script injection with only the loopback fixture allowed.
    fs.cpSync(source, fixture, {recursive:true});
    const file = path.join(fixture, "manifest.json");
    const manifest = JSON.parse(fs.readFileSync(file));
    manifest.host_permissions = ["http://127.0.0.1/*"];
    delete manifest.optional_host_permissions;
    fs.writeFileSync(file, JSON.stringify(manifest));
    await open(await browser.installExtension(fixture));
    await popup.waitForFunction(() => document.querySelector("#tabs .state")?.textContent === "Paused");
    const cache = () => popup.evaluate(async () => JSON.stringify(await chrome.storage.session.get(null)));
    assert.doesNotMatch(await cache(), /Safe heading|dummy-secret/);
    await site.evaluate(() => document.querySelector("form").remove());
    await popup.waitForFunction(() => document.querySelector("#tabs .state")?.textContent === "Extracted");
    const stored = await cache();
    assert.match(stored, /Safe heading/);
    assert.match(stored, /Guide \[redacted\]/);
    assert.doesNotMatch(stored, /dummy-secret|Form heading|Editable heading|person@example/);
    console.log("Loopback fixture paused at login, resumed after removal and cached only sanitized fields");
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
    fs.rmSync(fixture, {recursive:true, force:true});
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
