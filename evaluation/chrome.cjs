// Run against a freshly extracted standalone ZIP in a temporary Chrome profile.
const puppeteer = require("puppeteer-core");
const fs = require("node:fs");
const http = require("node:http");
const assert = require("node:assert/strict");
const cases = JSON.parse(fs.readFileSync("dist/cases.json", "utf8"));
const save = (name, value) => fs.writeFileSync("dist/" + name + ".json", JSON.stringify(value));

async function run() {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true, pipe: true, enableExtensions: true, protocolTimeout: 180000,
    args: ["--renderer-process-limit=6"]
  });
  const titles = cases.find(c => c.size === 500 && !c.mixed).tabs.map(t => t.title);
  const site = http.createServer((req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end("<title>" + titles[Number(req.url.slice(1))] + "</title>");
  });
  try {
    const id = await browser.installExtension(process.env.PACK);
    const base = "chrome-extension://" + id;
    const control = await browser.newPage();
    await control.goto(base + "/options/index.html");
    const runs = [];
    console.log(await browser.version());
    for (const c of cases) {
      const result = await control.evaluate(async tabs => {
        const { cluster } = await import("/services/engine.js");
        const payload = { tabs };
        cluster(payload);
        const times = [];
        let output;
        for (let trial = 0; trial < 3; trial++) {
          const start = performance.now();
          output = cluster(payload);
          times.push(performance.now() - start);
        }
        return { times, output };
      }, c.tabs);
      runs.push({ size: c.size, seed: c.seed, mixed: c.mixed, ...result });
      if (runs.length % 10 === 0) console.log("Engine finished", c.size);
    }
    save("chrome-engine", runs);
    if (process.env.ENGINE_ONLY) return;
    await new Promise(resolve => site.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + site.address().port + "/";
    const native = [];
    let count = 0;
    for (const size of [...new Set(cases.map(c => c.size))]) {
      while (count < size) {
        const end = Math.min(size, count + 5);
        await control.evaluate(async (url, start, names) => {
          await Promise.all(names.map(async (title, i) => {
            const tab = await chrome.tabs.create({ url: url + (start + i), active: false });
            for (let attempt = 0; attempt < 200; attempt++) {
              const current = await chrome.tabs.get(tab.id);
              if (current.status === "complete" && current.title === title) {
                await chrome.tabs.discard(tab.id);
                return;
              }
              await new Promise(r => setTimeout(r, 50));
            }
            throw Error("Test page failed to load " + i);
          }));
        }, url, count, titles.slice(count, end));
        count = end;
      }
      const state = () => control.evaluate(async () => (await chrome.tabs.query({ currentWindow: true }))
        .filter(t => t.url.startsWith("http:")).map(t => [t.id, t.title, t.discarded, t.groupId]));
      const before = await state();
      assert.equal(before.length, size);
      assert.ok(before.every(t => t[2] && t[3] === -1));
      const popup = await browser.newPage();
      const start = performance.now();
      await popup.goto(base + "/popup/popup.html");
      await popup.waitForSelector("#preview:enabled", { timeout: 90000 });
      const scan = performance.now();
      await popup.click("#preview");
      await popup.waitForSelector("#apply:not([hidden])");
      const preview = performance.now();
      await popup.click("#apply");
      await popup.waitForFunction(() => document.querySelector("#operation").textContent.startsWith("Organized"),
        { timeout: 90000 });
      const applied = performance.now();
      const after = await state();
      assert.equal(after.length, size);
      assert.ok(after.every(t => t[2] && t[3] >= 0));
      const undo = performance.now();
      await popup.click("#undo");
      await popup.waitForFunction(() => document.querySelector("#operation").textContent.includes("restored"),
        { timeout: 120000 });
      const finished = performance.now();
      assert.deepEqual(await state(), before);
      const row = { size, groups: new Set(after.map(t => t[3])).size, scan: scan - start,
        preview: preview - scan, apply: applied - preview, undo: finished - undo };
      console.log(row);
      native.push(row);
      fs.mkdirSync("docs/evaluation/phase13", { recursive: true });
      fs.writeFileSync("docs/evaluation/phase13/native.json", JSON.stringify(native, null, 2) + "\n");
      await popup.close();
    }
  } finally {
    site.closeAllConnections();
    site.close();
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
