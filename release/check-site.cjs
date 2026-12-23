// Exercise the built demo with the same security headers as the production branch.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const puppeteer = require("puppeteer-core");
const { headers, rewrites } = require("../vercel.json");
const policy = headers[0].headers;
const types = { html:"text/html", js:"text/javascript", css:"text/css", png:"image/png", mp4:"video/mp4", jpg:"image/jpeg", vtt:"text/vtt" };

async function check() {
  const server = http.createServer((req, res) => {
    const route = rewrites.find(r => r.source === req.url);
    const file = req.url === "/" ? "index.html" : (route?.destination || req.url).slice(1);
    if (!/^[a-z]+\.(html|js|css|png|mp4|jpg|vtt)$/.test(file) || !fs.existsSync("dist/public/" + file)) {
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
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {value: {
        writeText: async value => { window.copied = value; }
      }});
    });
    for (const name of ["chrome", "edge", "brave"]) {
      const address = name + "://extensions";
      await page.click('[aria-label="Copy ' + address + '"]');
      assert.equal(await page.evaluate(() => window.copied), address);
    }
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error(); }; });
    await page.click(".addresses button");
    assert.equal(await page.evaluate(() => getSelection().toString()), "chrome://extensions");
    await page.evaluate(() => { getSelection().removeAllRanges(); window.scrollTo(0,0); });
    for (const width of [320,390,768,851,1440]) {
      await page.setViewport({width,height:850});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width));
      assert.ok(await page.$$eval(".steps>div", cards => cards.every(card =>
        card.querySelector("button")?.getBoundingClientRect().right <= card.getBoundingClientRect().right ||
        !card.querySelector("button"))), "Copy button clipped at " + width);
      if (width === 390) await page.screenshot({path:"dist/mobile.png"});
    }
    assert.equal(await page.$eval('footer a[href^="https://github.com/"]', a => a.href), "https://github.com/yashcodesit/TabMind");
    for (const [id, duration, count] of [["walkthrough",54,12],["short",24,6]]) {
      await page.click('.watch-links a[href="/' + (id === "short" ? "short" : "watch") + '"]');
      await page.waitForSelector("#" + id, {visible:true});
      await page.$eval("#" + id, v => {
        v.muted = true;
        v.textTracks[0].mode = "showing";
        return v.play();
      });
      await page.waitForFunction((id,count) => {
        const v = document.getElementById(id);
        return v.currentTime > 0.25 && v.textTracks[0].cues?.length === count;
      }, {}, id, count);
      assert.ok(Math.abs(await page.$eval("#" + id, v => v.duration) - duration) < 0.2);
      assert.ok(await page.$$eval("video", vs => vs.filter(v => !v.paused).length === 1));
      for (const width of [320,390,850,1280]) {
        await page.setViewport({width,height:850});
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await (await page.$("#watch")).screenshot({path:"dist/" + id + ".png"});
    }
    await page.$eval("#short", v => v.pause());
    const origin = new URL(page.url()).origin;
    assert.equal(await page.$eval("nav .repo", a => a.href), "https://github.com/yashcodesit/TabMind");
    await page.goBack();
    await page.waitForSelector("#walkthrough", {visible:true});
    assert.equal(page.url(), origin + "/watch");
    await page.goForward();
    await page.waitForSelector("#short", {visible:true});
    for (const path of ["watch","short","install","evaluation","privacy"]) {
      for (const prefix of ["/", "/#"]) {
        await page.goto(origin + prefix + path);
        await page.waitForFunction(p => location.pathname === "/" + p && !location.hash, {}, path);
        assert.ok(await page.evaluate(id => {
          const rect = document.getElementById(id).getBoundingClientRect();
          return rect.top < innerHeight && rect.bottom > 0;
        }, path === "short" ? "watch" : path));
      }
    }
    assert.equal(await page.$$eval('a[href^="#"]', links => links.length), 0);
    assert.deepEqual(errors, []);
    await (await page.$("#install")).screenshot({path:"dist/install.png"});
    console.log("Demo grouping and editing passed under all configured headers");
  } finally {
    await browser?.close();
    server.closeAllConnections();
    server.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
