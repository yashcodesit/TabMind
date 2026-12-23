import { celebrate, dealCards } from "../effects.js";
import { listTabs, allSites } from "../services/tabService.js";
import { previewTab, requestPreview } from "../services/preview.js";
import { undoKey } from "../services/grouping.js";
import { groupColor, preferences, ready } from "../services/preferences.js";
import { autoKey } from "../services/automation.js";
import { optionalEngine } from "../services/optionalEngine.js";

const byId = id => document.getElementById(id);
const tabs = byId("tabs");
const expand = byId("expand");
const refresh = byId("refresh");
const settings = byId("settings");
const theme = byId("theme");
const preview = byId("preview");
const feedback = byId("feedback");
const groups = byId("groups");
const back = byId("back");
const apply = byId("apply");
const undo = byId("undo");
const operation = byId("operation");
const hint = byId("hint");
const previewHint = hint.textContent;
let plan = [];
let working = false;
let snapshot = [];
let pending;
let revision = 0;
let timer;
let autoEnabled = false;
let scanning = false;
let changed = false;
let restoring = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function activeList() {
  return groups.hidden ? tabs : groups;
}

function updateExpand() {
  expand.textContent = activeList().querySelector("details:not([open])") ? "Expand all" : "Collapse all";
}

function showDetails() {
  plan = [];
  preview.removeAttribute("aria-busy");
  apply.hidden = true;
  preview.hidden = false;
  hint.textContent = preferences.usePython && !preferences.strictPrivacy ? optionalEngine.hint : previewHint;
  groups.hidden = back.hidden = true;
  groups.replaceChildren();
  tabs.hidden = false;
  byId("sectionTitle").textContent = "Tab details";
  feedback.textContent = "";
  updateExpand();
}

function invalidate() {
  const hadPreview = pending || !groups.hidden;
  pending?.abort();
  pending = null;
  snapshot = [];
  preview.disabled = true;
  preview.querySelector("span").textContent = "Preview groups";
  showDetails();
  if (hadPreview) feedback.textContent = "Scan changed. Preview again for updated suggestions.";
}

function showPreview(data) {
  const titles = new Map(snapshot.map(tab => [tab.id, tab.title]));
  groups.replaceChildren();
  function addGroup(name, ids, color) {
    const row = element("details", "");
    if (color) row.style.setProperty("--marker", "color-mix(in srgb, " + color + " 72%, white)");
    const summary = element("summary", "");
    const title = element("span", name, "title");
    title.title = name;
    summary.append(title, element("span", ids.length + (ids.length === 1 ? " tab" : " tabs"), "state"));
    const list = element("ul", "", "panel");
    for (const id of ids) list.append(element("li", titles.get(id)));
    row.append(summary, list);
    row.addEventListener("toggle", updateExpand);
    groups.append(row);
  }
  plan = data.groups;
  plan.forEach((group, i) => addGroup(group.name, group.tab_ids, groupColor(i)));
  if (plan.length) {
    apply.hidden = false;
    preview.hidden = true;
    hint.textContent = undo.hidden ? "Create tab groups. Pinned and grouped tabs stay untouched."
      : "Undo keeps up to five recent actions per window.";
  }
  if (data.ungrouped_tab_ids.length) addGroup("Ungrouped", data.ungrouped_tab_ids);
  tabs.hidden = true;
  groups.hidden = back.hidden = false;
  byId("sectionTitle").textContent = data.selected_k + (data.selected_k === 1 ? " suggested group" : " suggested groups");
  feedback.textContent = (data.selected_k ? "Preview only. Your tabs are unchanged." : "No groups meet your size and keyword requirements.")
    + (tabs.children.length > snapshot.length ? " Paused or changing tabs excluded." : "");
  if (data.conflicts) feedback.textContent = "Already grouped under " + data.conflicts.join(", ") +
    ". Confident matches can join automatically with automatic grouping enabled.";
  updateExpand();
  if (plan.length) dealCards(document.querySelector(".stack"), groups);
}

await ready;
const { id: windowId, incognito } = await chrome.windows.getCurrent();
const automationKey = autoKey(windowId);
function showAuto(state) {
  byId("automation").hidden = !(preferences.automatic || preferences.autoMerge) || incognito;
  byId("autoStatus").textContent = state?.paused ? "Automation paused in this window"
    : (preferences.autoMerge ? "Auto-merge on" : "Auto grouping on") + (state?.text ? " · " + state.text : "");
  byId("pause").textContent = state?.paused ? "Resume" : "Pause";
  byId("pause").onclick = () => chrome.storage.session.set({ [automationKey]: { paused: !state?.paused } });
}
showAuto((await chrome.storage.session.get(automationKey))[automationKey]);
byId("preferences").onclick = () => chrome.runtime.openOptionsPage();
const key = undoKey(windowId);
undo.hidden = !(await chrome.storage.session.get(key))[key];
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes[key]) undo.hidden = !changes[key].newValue;
  if (area === "session" && changes[automationKey]) showAuto(changes[automationKey].newValue);
  if (area === "local" && changes.preferences) {
    scheduleReload();
    chrome.storage.session.get(automationKey).then(result => showAuto(result[automationKey]));
  }
});

async function modify(type) {
  if (working || (type === "APPLY_GROUPS" && !plan.length)) return;
  const groups = plan;
  working = true;
  operation.setAttribute("aria-busy", "true");
  operation.classList.remove("done");
  undo.disabled = refresh.disabled = true;
  invalidate();
  operation.textContent = type === "APPLY_GROUPS" ? "Creating tab groups…" : "Undoing grouping…";
  try {
    const result = await chrome.runtime.sendMessage({ type, windowId, groups });
    operation.textContent = result.text;
    operation.classList.toggle("done", /^(Organized |Grouping undone\.|Ungrouped )/.test(result.text));
    if (result.text.startsWith("Organized ")) celebrate(operation);
  } catch {
    operation.textContent = "Check your tab groups and reopen TabMind.";
  } finally {
    operation.removeAttribute("aria-busy");
    working = undo.disabled = false;
    reload();
  }
}
apply.onclick = () => modify("APPLY_GROUPS");
undo.onclick = () => modify("UNDO_GROUPS");
back.onclick = showDetails;
preview.onclick = async () => {
  if (pending || !snapshot.length || preview.disabled) return;
  operation.textContent = "";
  showDetails();
  const controller = new AbortController();
  pending = controller;
  preview.disabled = true;
  preview.setAttribute("aria-busy", "true");
  preview.querySelector("span").textContent = "Finding groups…";
  try {
    const data = await requestPreview(snapshot, controller.signal, preferences, windowId);
    if (!controller.signal.aborted) showPreview(data);
  } catch (error) {
    if (!controller.signal.aborted) feedback.textContent = error.message;
  } finally {
    if (pending === controller) {
      pending = null;
      preview.removeAttribute("aria-busy");
      preview.disabled = false;
      preview.querySelector("span").textContent = "Preview groups";
    }
  }
};

function renderRow(tab, open, force, results) {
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
    const result = await chrome.runtime.sendMessage({
      type: "READ_PAGE", id: tab.id, origin: tab.address, force
    }).catch(() => null) ?? { state: "No response" };
    const suspended = ["Frozen", "Sleeping"].includes(result.state);
    badge.textContent = suspended ? "Title ready" : result.state;
    results.set(tab.id, previewTab(tab, result));
    if (result.state === "Paused") {
      label.textContent = label.title = tab.host;
      panel.append(element("p", "Sign-in or contact field detected. Scanning resumes when it disappears."));
      return;
    }
    const cached = result.state === "Cached";
    badge.classList.toggle("success", suspended || cached || result.state === "Extracted");
    panel.append(element("small", tab.address));
    if (cached) panel.append(element("small", "Last read " + new Date(result.savedAt).toLocaleString()));
    if (result.signal) panel.append(element("small", "Page category · " + result.signal));
    if (result.description) panel.append(element("p", result.description));
    if (result.headings?.length) {
      const list = document.createElement("ul");
      for (const heading of result.headings) list.append(element("li", heading));
      panel.append(list);
    }
    if (result.state === "Title only" && !preferences.strictPrivacy) {
      const grant = element("button", "Allow site access");
      panel.append(element("p", "Read page categories, descriptions and headings on " + tab.host +
        (preferences.backgroundScan ? " across windows, including future background tabs." : " while TabMind is open.")), grant);
      grant.onclick = async () => {
        try {
          if (await chrome.permissions.request({ origins: [tab.site] })) return reload();
          grant.textContent = "Access declined · Try again";
        } catch {
          grant.textContent = "Access unavailable · Retry";
        }
      };
    } else if (!cached && result.state !== "Extracted") {
      const hints = {
        Reloading: "TabMind is reloading this page and will read it when ready.",
        Frozen: "Your browser froze this tab. Grouping uses its title and site until the page resumes.",
        Restricted: "Your browser blocked page access. The tab title and website are still available.",
        Navigating: "The page changed during the scan. TabMind checks again when navigation finishes.",
        "Timed out": "The page did not respond after two attempts. TabMind retries on activation.",
        "No response": "Your browser returned no page data. TabMind retries on activation.",
        Sleeping: "Sleeping tab. Grouping can use its title and site without reloading.",
        Loading: "TabMind will check this page when it finishes loading.",
        "No metadata": "No description or visible headings found."
      };
      panel.append(element("p", hints[result.state] || "TabMind couldn’t reach this page. Scan & repair can retry eligible background tabs."));
    }
  };
}

async function reload(force = false) {
  clearTimeout(timer);
  if (scanning && !force) {
    changed = true;
    return;
  }
  scanning = true;
  invalidate();
  changed = false;
  const current = ++revision;
  refresh.ariaBusy = "true";
  refresh.disabled = true;
  try {
    const { eligible, skipped } = await listTabs();
    const automatic = await chrome.permissions.contains(allSites);
    if (current !== revision) return;
    autoEnabled = automatic;
    refresh.hidden = preferences.strictPrivacy;
    refresh.querySelector("span").textContent = automatic ? "Scan & repair tabs" : preferences.backgroundScan ? "Enable auto-scan on all sites" : "Allow all sites for manual scans";
    byId("repairHint").textContent = automatic
      ? "Repair can reload background tabs. Save edits first."
      : "Optional. Preview works with titles alone.";
    byId("repairHint").hidden = false;
    if (preferences.strictPrivacy) byId("repairHint").textContent = "Strict privacy uses titles only.";
    updateAccessControls();
    const open = new Set([...tabs.querySelectorAll("details[open]")].map(row => row.dataset.id));
    const scroll = tabs.scrollTop;
    tabs.replaceChildren();
    byId("total").textContent = eligible.length + (eligible.length === 1 ? " web tab" : " web tabs");
    byId("message").textContent = "This window · " + skipped + " skipped";
    expand.hidden = !eligible.length;
    if (!eligible.length) tabs.textContent = "No ungrouped web tabs. Use Grouping preferences to auto-merge duplicates.";
    const results = new Map();
    const jobs = eligible.map(tab => renderRow(tab, open.has(String(tab.id)), force, results));
    let done = 0;
    const action = refresh.querySelector("span");
    const idle = action.textContent;
    if (automatic && jobs.length) action.textContent = "Scanning 0 of " + eligible.length;
    tabs.scrollTop = scroll;
    updateExpand();
    // Limit concurrent injections and discard queued work after a new scan.
    async function processNext() {
      while (current === revision && jobs.length) {
        await jobs.shift()();
        if (automatic && current === revision) action.textContent = "Scanning " + (++done) + " of " + eligible.length;
      }
    }
    await Promise.all(Array.from({ length: 4 }, processNext));
    if (current === revision) action.textContent = idle;
    if (current === revision && !changed && !restoring && !working) {
      snapshot = eligible.map(tab => results.get(tab.id)).filter(Boolean);
      if (snapshot.length > 500) feedback.textContent = "Preview supports up to 500 tabs. Try a smaller window.";
      else if (snapshot.length) preview.disabled = false;
      else if (eligible.length) feedback.textContent = "Waiting for paused or changing tabs.";
    }
  } catch {
    if (current !== revision) return;
    byId("total").textContent = "Tabs unavailable";
    byId("message").textContent = "Refresh to retry";
    tabs.textContent = "Check TabMind’s permissions in your browser.";
    expand.hidden = true;
  } finally {
    if (current === revision) {
      scanning = false;
      refresh.disabled = restoring || working;
      refresh.ariaBusy = String(restoring);
      if (changed) scheduleReload();
    }
  }
}

expand.onclick = () => {
  const list = activeList();
  const open = Boolean(list.querySelector("details:not([open])"));
  for (const row of list.children) row.open = open;
  updateExpand();
};
async function updateAccessControls() {
  const bulk = byId("bulk");
  bulk.hidden = true;
  if (byId("options").hidden) return;
  try {
    const { origins } = await chrome.permissions.getAll();
    byId("reloadPages").hidden = preferences.strictPrivacy || !await chrome.permissions.contains(allSites);
    bulk.hidden = byId("options").hidden || !origins?.length;
  } catch {
    notice.textContent = "Open your browser’s extension settings to review site access.";
  }
}
settings.onclick = () => {
  const options = byId("options");
  options.hidden = !options.hidden;
  settings.setAttribute("aria-expanded", String(!options.hidden));
  updateAccessControls();
};
theme.value = localStorage.getItem("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme.value;
theme.onchange = () => {
  document.documentElement.dataset.theme = theme.value;
  localStorage.setItem("theme", theme.value);
};

function scheduleReload() {
  if (working) return;
  invalidate();
  if (scanning) changed = true;
  clearTimeout(timer);
  timer = setTimeout(reload, 180);
}
for (const event of [chrome.tabs.onCreated, chrome.tabs.onRemoved, chrome.tabs.onMoved,
  chrome.tabs.onAttached, chrome.tabs.onDetached, chrome.tabs.onReplaced,
  chrome.permissions.onAdded, chrome.permissions.onRemoved]) {
  event.addListener(scheduleReload);
}
chrome.tabs.onUpdated.addListener((id, change) => {
  if (["url", "title", "status", "pinned", "groupId", "discarded", "frozen"].some(key => key in change)) scheduleReload();
});
chrome.runtime.onMessage.addListener(message => {
  if (message.type === "GATE_CLEARED") scheduleReload();
});
const notice = byId("notice");
refresh.onclick = async () => {
  try {
    if (preferences.strictPrivacy) return;
    const repair = autoEnabled;
    if (repair && !confirm("Repair can reload background pages and lose unsaved changes. OK to repair, or Cancel to scan without reloading.")) {
      await reload();
      return;
    }
    const allowed = autoEnabled || await chrome.permissions.request(allSites);
    notice.textContent = allowed ? "" : "Access declined. Preview still works with titles.";
    if (allowed && repair) {
      invalidate();
      restoring = true;
      refresh.disabled = true;
      refresh.ariaBusy = "true";
      const { id } = await chrome.windows.getCurrent();
      notice.textContent = "Scanning and restoring sleeping tabs…";
      const result = await chrome.runtime.sendMessage({ type: "RESTORE_SLEEPING", windowId: id });
      notice.textContent = result?.failed ? "Some sleeping tabs could not be restored." : "";
    }
    restoring = false;
    await reload(repair);
  } catch {
    restoring = false;
    refresh.disabled = scanning;
    refresh.ariaBusy = String(scanning);
    notice.textContent = "Check site access in your browser and retry.";
    scheduleReload();
  }
};
byId("revoke").onclick = async () => {
  if (!confirm("Remove TabMind’s access to all websites, including individual site grants?")) return;
  try {
    const { origins } = await chrome.permissions.getAll();
    if (origins?.length && !await chrome.permissions.remove({ origins })) throw new Error();
    notice.textContent = "Web access removed. You can still preview titles.";
    await reload();
  } catch {
    notice.textContent = "Couldn’t remove access. Review site access in your extension settings.";
  }
};
byId("reloadPages").onclick = async event => {
  if (!confirm("Reload eligible pages in this window? Unsaved work may be lost. Save changes first.")) return;
  const button = event.currentTarget;
  button.disabled = true;
  notice.textContent = "Reloading pages…";
  try {
    const { id } = await chrome.windows.getCurrent();
    const result = await chrome.runtime.sendMessage({ type: "RELOAD_WINDOW", windowId: id });
    if (result.error) throw new Error();
    notice.textContent = "Reload requested for " + result.count + " pages.";
  } catch {
    notice.textContent = "Reload interrupted. Check website access.";
  } finally {
    button.disabled = false;
  }
};
reload();
