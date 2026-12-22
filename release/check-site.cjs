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
    const response = await page.goto("http://127.0.0.1:" + server.address().port);
    for (const { key, value } of policy) assert.equal(response.headers()[key.toLowerCase()], value);
    await page.click("#group");
    await page.waitForFunction(() => document.querySelector("#group").textContent.includes("Edit titles"));
    await page.click("#group");
    assert.deepEqual(errors, []);
    console.log("Demo grouping and editing passed under all configured headers");
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
