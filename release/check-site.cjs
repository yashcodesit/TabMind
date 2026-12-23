// Exercise the built demo with the same security headers as the production branch.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const puppeteer = require("puppeteer-core");
const policy = require("../vercel.json").headers[0].headers;
const types = { html:"text/html", js:"text/javascript", css:"text/css", png:"image/png" };

async function check() {
  const server = http.createServer((req, res) => {
    const file = req.url === "/" ? "index.html" : req.url.slice(1);
    if (!/^[a-z]+\.(html|js|css|png)$/.test(file) || !fs.existsSync("dist/public/" + file)) {
      res.writeHead(404).end();
      return;
    }
    for (const { key, value } of policy) res.setHeader(key, value);
    res.setHeader("Content-Type", types[file.split(".").pop()]);
    res.end(fs.readFileSync("dist/public/" + file));
  });
  let browser;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    browser = await puppeteer.launch({ headless:true, pipe:true,
      executablePath:process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe" });
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", msg => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.setViewport({width:1280,height:860});
    const response = await page.goto("http://127.0.0.1:" + server.address().port);
    for (const { key, value } of policy) assert.equal(response.headers()[key.toLowerCase()], value);
    await page.waitForFunction(() => document.getAnimations().some(a => a.animationName === "bob"));
    await new Promise(r => setTimeout(r, 1450));
    await page.screenshot({path:"dist/hero.png"});
    await page.click("#group");
    assert.equal(await page.$$eval(".fireworks i", nodes => nodes.length), 32);
    await page.click("#motion");
    await page.waitForFunction(() => !document.querySelector(".fireworks") && !document.getAnimations().length);
    await page.waitForFunction(() => document.querySelector("#group").textContent.includes("Edit titles"));
    await page.click("#group");
    await page.click("#motion");
    await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
    await page.waitForFunction(() => document.querySelector("#motion").hidden);
    await page.click("#group");
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    for (const width of [320,390,768,851,1440]) {
      await page.setViewport({width,height:850});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
      if (width === 390) await page.screenshot({path:"dist/mobile.png"});
    }
    assert.deepEqual(errors, []);
    console.log("Demo grouping and editing passed under all configured headers");
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
