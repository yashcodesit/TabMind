// Run only with a freshly unpacked standalone build in PACK.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const puppeteer = require("puppeteer-core");

async function check() {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true, pipe: true, enableExtensions: true
  });
  const titles = ["OrbitLab GitHub", "North Bay GitHub", "OrbitLab shopping", "North Bay shopping"];
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.end("<title>" + titles[Number(req.url.slice(1))] + "</title>");
  });
  try {
    const id = await browser.installExtension(process.env.PACK);
    const base = "chrome-extension://" + id;
    const options = await browser.newPage();
    await options.setViewport({width:1280, height:800});
    await options.emulateMediaFeatures([{name:"prefers-color-scheme", value:"dark"}]);
    await options.goto(base + "/options/index.html");
    assert.equal(await options.evaluate(() => chrome.runtime.getManifest().version),
      JSON.parse(fs.readFileSync("extension/manifest.json")).version);
    assert.deepEqual(await options.evaluate(async () => (await chrome.permissions.getAll()).origins), []);
    assert.equal(await options.$eval("#automatic", e => e.checked), false);
    await options.type("#projects", "OrbitLab\nNorth-Bay");
    await options.click("#save");
    await options.waitForFunction(() => document.querySelector("#status").textContent === "Preferences saved");
    assert.ok(await options.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
    fs.mkdirSync("docs/store", {recursive:true});
    await options.screenshot({path:"docs/store/preferences.png"});
    await options.emulateMediaFeatures([{name:"prefers-color-scheme", value:"light"}]);
    await options.screenshot({path:"docs/store/preferences-light.png"});
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const pages = [];
    for (let i = 0; i < titles.length; i++) {
      const page = await browser.newPage();
      await page.goto("http://127.0.0.1:" + server.address().port + "/" + i);
      pages.push(page);
    }
    const popup = await browser.newPage();
    await popup.setViewport({width:380, height:600});
    await popup.goto(base + "/popup/popup.html");
    const layout = () => popup.evaluate(async () =>
      (await chrome.tabs.query({currentWindow:true})).map(t => [t.id, t.groupId]));
    const before = await layout();
    await popup.waitForSelector("#preview:enabled");
    await popup.click("#preview");
    await popup.waitForSelector("#apply:not([hidden])");
    await popup.click("#groups summary");
    await popup.screenshot({path:"docs/store/preview.png", fullPage:true});
    await popup.click("#apply");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.startsWith("Organized"));
    const groups = await popup.evaluate(async () => (await chrome.tabGroups.query({})).map(g => g.title).sort());
    assert.deepEqual(groups, ["North-Bay", "OrbitLab"]);
    await popup.click("#undo");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.includes("restored"));
    assert.deepEqual(await layout(), before);
    console.log("Clean install, project preview, apply and exact Undo passed");
    if (process.env.PUBLIC_PAGES === "1") {
      const urls = ["https://react.dev/reference/react/useState", "https://react.dev/reference/react/useEffect",
        "https://docs.python.org/3/tutorial/", "https://docs.python.org/3/library/"];
      for (const [i, page] of pages.entries()) {
        const response = await page.goto(urls[i], {waitUntil:"domcontentloaded"});
        assert.ok(response.ok(), "Public documentation unavailable");
      }
      await popup.reload();
      await popup.waitForSelector("#preview:enabled");
      await popup.click("#preview");
      await popup.waitForSelector("#apply:not([hidden])");
      const sets = await popup.$$eval("#groups details", rows =>
        rows.map(row => [...row.querySelectorAll("li")].map(li => li.textContent)));
      console.log(sets);
      assert.equal(sets.length, 2);
      assert.ok(sets.some(group => group.length === 2 && group.every(t => t.includes("React"))));
      assert.ok(sets.some(group => group.length === 2 && group.every(t => t.includes("Python"))));
    }
  } finally {
    server.closeAllConnections();
    server.close();
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
