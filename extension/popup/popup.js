import { listTabs, readPage } from "../services/tabService.js";

const byId = id => document.getElementById(id);
const tabs = byId("tabs");
const expand = byId("expand");
const refresh = byId("refresh");
const settings = byId("settings");
const theme = byId("theme");
let revision = 0;
let timer;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function updateExpand() {
  expand.textContent = tabs.querySelector("details:not([open])") ? "Expand all" : "Collapse all";
}

function renderRow(tab, open) {
  const row = document.createElement("details");
  row.dataset.id = tab.id;
  row.open = open;
  const summary = document.createElement("summary");
  const label = element("span", tab.title, "title");
  label.title = tab.title;
  label.append(element("small", tab.host));
  const badge = element("span", "Checking", "state");
  summary.append(label, badge);
  const panel = element("div", "", "panel");
  row.append(summary, panel);
  row.addEventListener("toggle", updateExpand);
  tabs.append(row);

  return async () => {
    const result = await readPage(tab);
    badge.textContent = result.state;
    badge.classList.toggle("success", result.state === "Extracted");
    panel.append(element("small", tab.address));
    if (result.description) panel.append(element("p", result.description));
    if (result.headings?.length) {
      const list = document.createElement("ul");
      for (const heading of result.headings) list.append(element("li", heading));
      panel.append(list);
    }
    if (result.state === "Title only") {
      const grant = element("button", "Allow site access");
      panel.append(element("p", "Read descriptions and headings on " + tab.host + " across eligible tabs."), grant);
      grant.onclick = async () => {
        try {
          if (await chrome.permissions.request({ origins: [tab.site] })) return reload();
          grant.textContent = "Access declined · Try again";
        } catch {
          grant.textContent = "Access unavailable · Retry";
        }
      };
    } else if (result.state !== "Extracted") {
      panel.append(element("p", result.state === "No metadata"
        ? "No description or visible headings found."
        : "Page unavailable. Open the tab and refresh to retry."));
    }
  };
}

async function reload() {
  clearTimeout(timer);
  const current = ++revision;
  refresh.ariaBusy = "true";
  refresh.disabled = true;
  try {
    const { eligible, skipped } = await listTabs();
    if (current !== revision) return;
    const open = new Set([...tabs.querySelectorAll("details[open]")].map(row => row.dataset.id));
    const scroll = tabs.scrollTop;
    tabs.replaceChildren();
    byId("total").textContent = eligible.length + (eligible.length === 1 ? " web tab" : " web tabs");
    byId("message").textContent = "This window · " + skipped + " skipped";
    expand.hidden = !eligible.length;
    if (!eligible.length) tabs.textContent = "Open an unpinned HTTP or HTTPS page in this window.";
    const jobs = eligible.map(tab => renderRow(tab, open.has(String(tab.id))));
    tabs.scrollTop = scroll;
    updateExpand();
    // Limit concurrent injections and discard queued work after a new scan.
    async function processNext() {
      while (current === revision && jobs.length) await jobs.shift()();
    }
    await Promise.all(Array.from({ length: 4 }, processNext));
  } catch {
    if (current !== revision) return;
    byId("total").textContent = "Tabs unavailable";
    byId("message").textContent = "Refresh to retry";
    tabs.textContent = "Check TabMind’s permissions in Chrome.";
    expand.hidden = true;
  } finally {
    if (current === revision) {
      refresh.disabled = false;
      refresh.ariaBusy = "false";
    }
  }
}

expand.onclick = () => {
  const open = Boolean(tabs.querySelector("details:not([open])"));
  for (const row of tabs.children) row.open = open;
  updateExpand();
};
settings.onclick = () => {
  const options = byId("options");
  options.hidden = !options.hidden;
  settings.setAttribute("aria-expanded", String(!options.hidden));
};
theme.value = localStorage.getItem("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme.value;
theme.onchange = () => {
  document.documentElement.dataset.theme = theme.value;
  localStorage.setItem("theme", theme.value);
};

function scheduleReload() {
  clearTimeout(timer);
  timer = setTimeout(reload, 180);
}
for (const event of [chrome.tabs.onCreated, chrome.tabs.onRemoved, chrome.tabs.onMoved,
  chrome.tabs.onAttached, chrome.tabs.onDetached, chrome.permissions.onAdded, chrome.permissions.onRemoved]) {
  event.addListener(scheduleReload);
}
chrome.tabs.onUpdated.addListener((id, change) => {
  if (["url", "title", "status", "pinned", "discarded"].some(key => key in change)) scheduleReload();
});
refresh.onclick = reload;
reload();
