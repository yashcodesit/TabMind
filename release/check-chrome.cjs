// PACK points to a fresh standalone build or the source extension directory.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const puppeteer = require("puppeteer-core");

async function check() {
  const source = fs.realpathSync(process.env.PACK) === fs.realpathSync("extension");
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
    assert.equal(await options.$eval("#engineSettings", e => !e.hidden), source);
    assert.equal(await options.$eval("#usePython", e => e.checked), false);
    await options.type("#projects", "OrbitLab\nNorth-Bay");
    await options.click("#save");
    await options.waitForFunction(() => document.querySelector("#status").textContent === "Preferences saved");
    if (!source) {
      assert.ok(await options.evaluate(() => document.documentElement.scrollHeight <= innerHeight));
      fs.mkdirSync("docs/store", {recursive:true});
      const settle = () => options.evaluate(() => Promise.all(document.getAnimations()
        .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
      await settle();
      await options.screenshot({path:"docs/store/preferences.png"});
      await options.emulateMediaFeatures([{name:"prefers-color-scheme", value:"light"}]);
      await options.waitForFunction(() => getComputedStyle(document.querySelector("section")).backgroundColor === "rgb(255, 255, 255)");
      await settle();
      await options.screenshot({path:"docs/store/preferences-light.png"});
    }
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const pages = [];
    for (let i = 0; i < titles.length; i++) {
      const page = await browser.newPage();
      await page.goto("http://127.0.0.1:" + server.address().port + "/" + i);
      pages.push(page);
    }
    const popup = await browser.newPage();
    await popup.emulateMediaFeatures([{name:"prefers-reduced-motion", value:"no-preference"}]);
    const requests = [];
    popup.on("request", req => {
      if (req.method() === "POST") requests.push(req.url());
    });
    await popup.setViewport({width:380, height:600});
    await popup.goto(base + "/popup/popup.html");
    const layout = () => popup.evaluate(async () =>
      (await chrome.tabs.query({currentWindow:true})).map(t => [t.id, t.groupId]));
    const before = await layout();
    await popup.waitForSelector("#preview:enabled");
    await popup.waitForFunction(() => document.getAnimations().some(a => a.animationName === "float-tabs"));
    await popup.click("#motion");
    await options.waitForFunction(() => !document.documentElement.classList.contains("moving"), {polling:100});
    await popup.reload();
    assert.equal(await popup.$eval("#motion", e => e.title), "Play animations");
    await popup.click("#motion");
    await options.waitForFunction(() => document.documentElement.classList.contains("moving"), {polling:100});
    await popup.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await popup.waitForFunction(() => document.querySelector("#motion").hidden);
    assert.equal(await popup.evaluate(() => document.getAnimations().length), 0);
    await popup.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"no-preference"}]);
    await popup.waitForSelector("#motion", {visible:true});
    await popup.click("#settings");
    await popup.select("#theme", "dark");
    await popup.click("#settings");
    await popup.waitForSelector("#preview:enabled");
    await new Promise(r => setTimeout(r, 450));
    const checkLayout = async () => assert.ok(await popup.evaluate(() =>
      document.documentElement.scrollWidth <= 380 && document.querySelector("footer").getBoundingClientRect().bottom <= 600));
    await checkLayout();
    await popup.screenshot({path:"dist/popup-dark.png"});
    await popup.click("#settings");
    await popup.select("#theme", "light");
    await popup.click("#settings");
    await popup.click("#preview");
    await popup.waitForSelector("#apply:not([hidden])");
    await popup.click("#groups summary");
    await new Promise(r => setTimeout(r, 550));
    await checkLayout();
    assert.ok(await popup.$eval("#groups details[open] .panel", e => e.getBoundingClientRect().height > 0));
    console.log("Motion toggle, persistence, reduced motion, themes and popup layout passed");
    if (!source) await popup.screenshot({path:"docs/store/preview.png", fullPage:true});
    await popup.click("#apply");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.startsWith("Organized"));
    const groups = await popup.evaluate(async () => (await chrome.tabGroups.query({})).map(g => g.title).sort());
    assert.deepEqual(groups, ["North-Bay", "OrbitLab"]);
    await checkLayout();
    await popup.click("#undo");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.includes("restored"));
    assert.deepEqual(await layout(), before);
    assert.deepEqual(requests, []);
    console.log(source ? "Source" : "ZIP", "JavaScript preview, apply and exact Undo passed without POST");
    if (source && process.env.CHECK_PYTHON === "1") {
      const toggle = async () => {
        await options.bringToFront();
        await options.click("#usePython");
        await options.click("#save");
        await options.waitForFunction(() => document.querySelector("#status").textContent === "Preferences saved");
        await popup.bringToFront();
        await popup.reload();
        await popup.waitForSelector("#preview:enabled");
      };
      await toggle();
      assert.match(await popup.$eval("#hint", e => e.textContent), /Python/);
      await popup.click("#preview");
      await popup.waitForFunction(() => !document.querySelector("#apply").hidden ||
        document.querySelector("#feedback").textContent);
      assert.ok(await popup.$eval("#apply", e => !e.hidden), await popup.$eval("#feedback", e => e.textContent));
      assert.deepEqual(requests, ["http://127.0.0.1:8000/cluster"]);
      await toggle();
      await popup.click("#preview");
      await popup.waitForSelector("#apply:not([hidden])");
      assert.equal(requests.length, 1);
      console.log("Opt-in local Python preview and switching back to JavaScript passed");
    }
    // Reproduce a mixed scan and repeat with a protected, numbered group.
    titles.splice(0, 4, "Ada - LeetCode Profile", "Path Sum II - LeetCode",
      "Dashboard - Internet Watchdog", "Profile | LinkedIn");
    await Promise.all(pages.map(page => page.reload()));
    const previewAgain = async () => {
      await popup.reload();
      await popup.waitForSelector("#preview:enabled");
      await popup.click("#preview");
      await popup.waitForSelector("#groups:not([hidden])");
    };
    await previewAgain();
    assert.deepEqual(await popup.$$eval("#groups details", rows => rows.map(row =>
      [row.querySelector(".title").textContent, row.querySelectorAll("li").length])),
      [["LeetCode", 2], ["Ungrouped", 2]]);
    await popup.click("#apply");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.startsWith("Organized"));
    await popup.evaluate(async () => {
      const [group] = await chrome.tabGroups.query({});
      await chrome.tabGroups.update(group.id, {title:"LeetCode (2)"});
    });
    titles[2] = "Two Sum - LeetCode";
    titles[3] = "Ben - LeetCode Profile";
    await Promise.all(pages.slice(2).map(page => page.reload()));
    await previewAgain();
    assert.equal(await popup.$eval("#apply", e => e.hidden), true);
    assert.match(await popup.$eval("#feedback", e => e.textContent), /Already grouped/);
    await popup.click("#undo");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.includes("restored"));
    assert.deepEqual(await layout(), before);
    console.log("Mixed LeetCode scan, duplicate prevention and Undo passed");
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
