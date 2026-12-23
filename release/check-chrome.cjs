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
    const index = Number(req.url.slice(1));
    const initial = ["React hooks", "React state", "React components", "React effects"];
    res.end("<title>" + (index >= 4 ? initial[index - 4] : titles[index]) + "</title>");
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
    await options.waitForFunction(() => document.querySelector("#threshold").value !== "");
    const values = () => options.evaluate(() => ["automatic","autoMerge","threshold","minSize"].map(id => {
      const field = document.getElementById(id);
      return field.type === "checkbox" ? field.checked : field.valueAsNumber;
    }));
    assert.deepEqual(await values(), [true, true, 2, 2]);
    assert.equal(await options.$eval("#engineSettings", e => !e.hidden), source);
    assert.equal(await options.$eval("#usePython", e => e.checked), false);
    if (!source) {
      fs.mkdirSync("docs/store", {recursive:true});
      const settle = () => options.evaluate(() => Promise.all(document.getAnimations()
        .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
      await settle();
      assert.ok(await options.evaluate(() => document.documentElement.scrollHeight <= innerHeight),
        "Preferences height " + await options.evaluate(() => document.documentElement.scrollHeight));
      await options.screenshot({path:(process.env.SCREENSHOT_DIR || "docs/store") + "/preferences.png"});
      await options.emulateMediaFeatures([{name:"prefers-color-scheme", value:"light"}]);
      await options.waitForFunction(() => getComputedStyle(document.querySelector("section")).backgroundColor === "rgb(255, 255, 255)");
      await settle();
      await options.screenshot({path:(process.env.SCREENSHOT_DIR || "docs/store") + "/preferences-light.png"});
    }
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    // No preference writes before testing the actual fresh-install behavior.
    const firstRun = await options.evaluate(async port => {
      const ids = [];
      for (let i = 0; i < 2; i++) ids.push((await chrome.tabs.create({
        active:false, url:"http://127.0.0.1:" + port + "/" + (i + 4)
      })).id);
      return ids;
    }, server.address().port);
    await options.waitForFunction(async ids => {
      const [a,b] = await Promise.all(ids.map(id => chrome.tabs.get(id)));
      return a.groupId >= 0 && a.groupId === b.groupId &&
        (await chrome.tabGroups.get(a.groupId)).title === "React Development";
    }, {polling:150, timeout:12000}, firstRun);
    const original = await options.evaluate(async id => (await chrome.tabs.get(id)).groupId, firstRun[0]);
    for (const i of [6, 7]) {
      const id = await options.evaluate(async (port, i) => {
        const tab = await chrome.tabs.create({ active:false, url:"http://127.0.0.1:" + port + "/" + i });
        if (i === 7) {
          const copy = await chrome.tabs.group({tabIds:[tab.id]});
          await chrome.tabGroups.update(copy, {title:"React Development (2)"});
        }
        return tab.id;
      }, server.address().port, i);
      firstRun.push(id);
      await options.waitForFunction(async (id, target) => (await chrome.tabs.get(id)).groupId === target,
        {polling:150, timeout:8000}, id, original);
    }
    assert.deepEqual(await options.evaluate(() => chrome.storage.local.get("preferences")), {});
    console.log("Fresh install grouped two tabs, routed a third and merged a duplicate without settings changes");
    await options.evaluate(async ids => {
      await chrome.tabs.remove(ids);
      await chrome.storage.session.clear();
    }, firstRun);
    // Turn automation off to exercise the manual preview workflow separately.
    await options.click("#automatic");
    await options.click("#autoMerge");
    await options.type("#projects", "OrbitLab\nNorth-Bay");
    await options.click("#save");
    await options.waitForFunction(() => document.querySelector("#status").textContent === "Preferences saved");
    await options.reload();
    await options.waitForFunction(() => !document.querySelector("#automatic").checked &&
      document.querySelector("#projects").value.includes("OrbitLab"));
    assert.deepEqual(await values(), [false, false, 2, 2]);
    await options.click("#reset");
    assert.deepEqual(await values(), [true, true, 2, 2]);
    await options.reload();
    await options.waitForFunction(() => document.querySelector("#projects").value.includes("OrbitLab"));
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
    assert.ok(await popup.$(".effects .mini"), "Card animation missing");
    await popup.click("#groups summary");
    await popup.waitForFunction(() => !document.querySelector(".effects"));
    await new Promise(r => setTimeout(r, 320));
    await checkLayout();
    assert.ok(await popup.$eval("#groups details[open] .panel", e => e.getBoundingClientRect().height > 0));
    console.log("Motion toggle, persistence, reduced motion, themes and popup layout passed");
    if (!source) await popup.screenshot({path:(process.env.SCREENSHOT_DIR || "docs/store") + "/preview.png", fullPage:true});
    await popup.click("#apply");
    await popup.waitForFunction(() => document.querySelector("#operation").textContent.startsWith("Organized"));
    assert.ok(await popup.$(".effects .spark"), "Success animation missing");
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
        if (!await options.$eval("#usePython", e => e.checked)) {
          await options.type("#pairing", process.env.TABMIND_TEST_CODE);
        }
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
    // Start with no groups and no eligible pages. Do not use Preview or Organize.
    await Promise.all(pages.map(page => page.goto("about:blank")));
    await options.bringToFront();
    assert.equal(await options.$eval("#threshold", e => e.valueAsNumber), 2);
    await options.click("#automatic");
    await options.click("#save");
    await options.waitForFunction(() => document.querySelector("#status").textContent === "Preferences saved");
    titles.splice(0, 4, "React state", "React hooks", "React components", "Guitar concert");
    const loadTopic = i => pages[i].goto("http://127.0.0.1:" + server.address().port + "/" + i);
    await loadTopic(0);
    await loadTopic(1);
    await popup.waitForFunction(async () => {
      const groups = await chrome.tabGroups.query({});
      return groups.length === 1 && groups[0].title === "React Development" &&
        (await chrome.tabs.query({groupId:groups[0].id})).length === 2;
    }, {polling:200, timeout:12000});
    const firstId = await popup.evaluate(async () => (await chrome.tabGroups.query({}))[0].id);
    await loadTopic(2);
    await popup.waitForFunction(async id => (await chrome.tabs.query({groupId:id})).length === 3,
      {polling:150, timeout:6000}, firstId);
    await loadTopic(3);
    await new Promise(resolve => setTimeout(resolve, 900));
    assert.equal(await popup.evaluate(async () => (await chrome.tabs.query({title:"Guitar concert"}))[0].groupId), -1);
    await popup.bringToFront();
    await popup.click("#undo");
    await popup.waitForFunction(async id => (await chrome.tabs.query({groupId:id})).length === 2,
      {polling:150, timeout:6000}, firstId);
    await options.bringToFront();
    await options.click("#automatic");
    await options.click("#save");
    await options.waitForFunction(() => document.querySelector("#status").textContent === "Preferences saved");
    await popup.evaluate(async id => {
      await chrome.tabs.ungroup((await chrome.tabs.query({groupId:id})).map(t => t.id));
      await chrome.storage.session.remove("automation:" + (await chrome.windows.getCurrent()).id);
    }, firstId);
    await popup.bringToFront();
    console.log("Two tabs created a group, a third joined it, an unrelated tab stayed out and Undo restored the pair");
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
    // Intercept every navigation locally. No LeetCode account or website access needed.
    const openPractice = async (page, n) => {
      await page.setRequestInterception(true);
      page.on("request", req => req.respond({ contentType: "text/html", body: "<title>Problem " + n + "</title>" }));
      await page.goto("https://leetcode.com/problems/test-" + n);
    };
    for (const [i, page] of pages.entries()) await openPractice(page, i);
    const target = await popup.evaluate(async () => {
      const rows = await chrome.tabs.query({ url:"https://leetcode.com/*" });
      const ids = [];
      for (const [i, tab] of rows.slice(0, 3).entries()) {
        const id = await chrome.tabs.group({ tabIds:[tab.id] });
        await chrome.tabGroups.update(id, { title:i === 2 ? "LeetCode (2)" : "LeetCode", color:i ? "blue" : "green" });
        ids.push(id);
      }
      return ids[0];
    });
    const frozen = await pages[3].createCDPSession();
    await frozen.send("Page.setWebLifecycleState", { state:"frozen" });
    await options.bringToFront();
    await options.click("#autoMerge");
    await options.click("#save");
    const joined = async count => popup.waitForFunction(async (groupId, size) =>
      (await chrome.tabs.query({groupId})).length === size, {polling:150, timeout:8000}, target, count);
    await joined(4);
    assert.deepEqual(await popup.evaluate(async () =>
      (await chrome.tabGroups.query({})).map(g => [g.title, g.color])), [["LeetCode", "green"]]);
    await popup.bringToFront();
    await popup.waitForSelector("#undo:not([hidden])");
    await popup.click("#undo");
    await popup.waitForFunction(async () => (await chrome.tabGroups.query({})).length === 3, {polling:150});
    await popup.waitForSelector("#pause");
    await popup.waitForFunction(() => document.querySelector("#pause").textContent === "Resume");
    await popup.click("#pause");
    await joined(4);
    const extra = await browser.newPage();
    await openPractice(extra, 4);
    await joined(5);
    await frozen.send("Page.setWebLifecycleState", {state:"active"});
    console.log("Duplicate merge, frozen page, Undo, resume and single new LeetCode tab passed");
    // Use synthetic pages with intercepted navigation so tests never reach the sites.
    const openTopic = async (host, title) => {
      const page = await browser.newPage();
      await page.setRequestInterception(true);
      page.on("request", req => req.respond({contentType:"text/html", body:"<title>" + title + "</title>"}));
      await page.goto("https://" + host + "/example");
      return page;
    };
    await openTopic("react.dev", "useState reference");
    await openTopic("spotify.com", "Playlist");
    await popup.evaluate(async () => {
      for (const [name, title] of [["React Development", "useState reference"], ["Entertainment", "Playlist"]]) {
        const [tab] = await chrome.tabs.query({title});
        const id = await chrome.tabs.group({tabIds:[tab.id]});
        await chrome.tabGroups.update(id, {title:name});
      }
    });
    const tutorial = await openTopic("www.youtube.com", "Loading");
    const music = await openTopic("www.youtube.com", "Live music concert");
    await openTopic("www.youtube.com", "Unrelated science video");
    await tutorial.evaluate(() => { document.title = "React hooks tutorial"; });
    await popup.waitForFunction(async () => {
      const groups = await chrome.tabGroups.query({});
      const tabs = await chrome.tabs.query({url:"https://www.youtube.com/*"});
      const groupOf = title => groups.find(g => g.id === tabs.find(t => t.title === title)?.groupId)?.title;
      return groupOf("React hooks tutorial") === "React Development" &&
        groupOf("Live music concert") === "Entertainment" &&
        tabs.find(t => t.title === "Unrelated science video")?.groupId === -1;
    }, {polling:150, timeout:10000});
    console.log("Same-site videos routed to different existing topics, unrelated video stayed ungrouped");
    const other = await openTopic("www.youtube.com", "Movie trailer");
    const tabId = async title => popup.evaluate(async value => (await chrome.tabs.query({ title:value }))[0].id, title);
    const musicId = await tabId("Live music concert"), otherId = await tabId("Movie trailer");
    const entertainment = await popup.evaluate(async id => (await chrome.tabs.get(id)).groupId, musicId);
    const waitForGroup = (id, group) => popup.waitForFunction(async (id, group) =>
      (await chrome.tabs.get(id)).groupId === group, {polling:150, timeout:8500}, id, group);
    await waitForGroup(otherId, entertainment);
    await other.evaluate(() => { document.title = "Movie trailer part two"; });
    await music.evaluate(() => {
      history.pushState({}, "", "/watch?v=lesson");
      document.title = "Loading";
      setTimeout(() => { document.title = "Python fundamentals - YouTube"; }, 100);
    });
    await waitForGroup(musicId, -1);
    await waitForGroup(otherId, entertainment);
    await popup.bringToFront();
    await popup.waitForFunction(() => document.querySelector("#autoStatus").textContent.includes("Topic changed"));
    await popup.click("#undo");
    await waitForGroup(musicId, entertainment);
    await music.evaluate(() => { document.title = "Shopping deals - YouTube"; });
    await new Promise(r => setTimeout(r, 2000));
    await waitForGroup(musicId, entertainment);
    console.log("YouTube navigation ungrouped the changed video only. Undo and pause passed.");
    const lesson = "(8) Python for AI - Full Beginner Course - YouTube";
    await openTopic("www.youtube.com", lesson);
    const python = await popup.evaluate(async title => {
      const [tab] = await chrome.tabs.query({title});
      const id = await chrome.tabs.group({tabIds:[tab.id]});
      await chrome.tabGroups.update(id, {title:"Python Ai"});
      return id;
    }, lesson);
    await music.evaluate(() => { document.title = "Live music concert"; });
    await popup.bringToFront();
    await popup.waitForFunction(() => document.querySelector("#pause").textContent === "Resume");
    await popup.click("#pause");
    const course = "(8) python full course - YouTube";
    await openTopic("www.youtube.com", course);
    await waitForGroup(await tabId(course), python);
    await popup.evaluate(id => {
      window.transitions = [];
      chrome.tabs.onUpdated.addListener((tabId, change) => {
        if (id === tabId && change.groupId !== undefined) window.transitions.push(change.groupId);
      });
    }, musicId);
    await music.evaluate(() => {
      history.pushState({}, "", "/watch?v=python");
      document.title = "Loading";
      setTimeout(() => { document.title = "(9) python full course - YouTube"; }, 200);
    });
    await waitForGroup(musicId, python);
    await new Promise(r => setTimeout(r, 1800));
    assert.deepEqual(await popup.evaluate(() => window.transitions), [python]);
    await popup.bringToFront();
    await popup.click("#undo");
    await waitForGroup(musicId, entertainment);
    await waitForGroup(otherId, entertainment);
    console.log("Python Ai course matching, direct transfer and one-step Undo passed");

  } finally {
    server.closeAllConnections();
    server.close();
    await browser.close();
  }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
