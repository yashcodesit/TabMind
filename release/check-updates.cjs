// Run alongside check-chrome.cjs in a disposable browser with the built ZIP extracted to PACK.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const puppeteer = require("puppeteer-core");

async function check() {
  const folder = fs.mkdtempSync(path.resolve("dist/update-check-"));
  const zip = fs.readFileSync("dist/public/TabMind.zip");
  const sha256 = crypto.createHash("sha256").update(zip).digest("hex");
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless:true, pipe:true, enableExtensions:true
  });
  try {
    await browser.defaultBrowserContext().setDownloadBehavior({policy:"allow", downloadPath:folder});
    const id = await browser.installExtension(process.env.PACK);
    const target = await browser.waitForTarget(t => t.type() === "service_worker" && t.url().includes(id));
    const worker = await target.createCDPSession();
    const page = await browser.newPage();
    await page.setViewport({width:380, height:600});
    await page.goto("chrome-extension://" + id + "/popup/popup.html");
    await page.waitForFunction(async () => (await chrome.alarms.get("tabmind-release"))?.periodInMinutes === 360);
    const installed = await page.evaluate(() => chrome.runtime.getManifest().version);
    if (process.env.LIVE_CHECK === "1") {
      await page.click("#checkRelease");
      await page.waitForFunction(() => document.querySelector("#checkRelease").textContent.includes("Up to date"));
      const live = await page.evaluate(async () => (await chrome.storage.local.get("release")).release);
      assert.deepEqual(live, {version:installed, sha256});
      console.log("Live Vercel version and digest confirmed in Chrome");
    }
    let version = "2.10.0", offline = false, badZip = true;
    const site = "https://tabmind-by-yash.vercel.app/";
    await worker.send("Fetch.enable", {patterns:[{urlPattern:site + "release.json"}]});
    worker.on("Fetch.requestPaused", async ({requestId}) => {
      if (offline) return worker.send("Fetch.failRequest", {requestId, errorReason:"InternetDisconnected"});
      await worker.send("Fetch.fulfillRequest", {requestId, responseCode:200,
        responseHeaders:[{name:"Content-Type",value:"application/json"},{name:"Access-Control-Allow-Origin",value:"*"}],
        body:Buffer.from(JSON.stringify({version,sha256})).toString("base64")});
    });
    await page.setRequestInterception(true);
    page.on("request", r => r.url() === site + "TabMind.zip" && (badZip || process.env.LIVE_CHECK !== "1") ?
      r.respond({headers:{"Access-Control-Allow-Origin":"*"},body:badZip ? Buffer.from("invalid") : zip}) : r.continue());
    // Trigger the actual background alarm without waiting six hours.
    await page.evaluate(() => chrome.alarms.create("tabmind-release", {when:Date.now()+1500, periodInMinutes:360}));
    await page.waitForSelector("#update:not([hidden])", {timeout:12000});
    assert.equal(await page.evaluate(() => chrome.action.getBadgeText({})), "NEW");
    assert.equal(await page.$eval("#nextVersion", e => e.textContent), "v" + version);
    await page.screenshot({path:"dist/update-notice.png"});
    offline = true;
    await page.click("#checkRelease");
    await page.waitForFunction(() => document.querySelector("#checkRelease").textContent.includes("Retry"));
    assert.equal(await page.$eval("#update", e => e.hidden), false);
    offline = false;
    await page.click("#updateNow");
    await page.waitForFunction(() => document.querySelector("#updateHint").textContent.includes("Couldn’t"));
    assert.deepEqual(fs.readdirSync(folder), []);
    badZip = false;
    await page.click("#updateNow");
    await page.waitForFunction(() => document.querySelector("#updateHint").textContent.includes("Extract"));
    const file = path.join(folder, "TabMind.zip");
    for (let n = 0; n < 50 && !fs.existsSync(file); n++) await new Promise(r => setTimeout(r,100));
    assert.ok(fs.readFileSync(file).equals(zip));
    version = installed;
    await page.click("#checkRelease");
    await page.waitForFunction(() => document.querySelector("#checkRelease").textContent.includes("Up to date"));
    assert.equal(await page.evaluate(() => chrome.action.getBadgeText({})), "");
    assert.equal(await page.$eval("#update", e => e.hidden), true);
    console.log("Timed check, popup and toolbar badges, offline retry, mismatch rejection, ZIP download and badge clearing passed");
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
