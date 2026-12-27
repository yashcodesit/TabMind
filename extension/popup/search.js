const input = document.querySelector("#findTab");
const list = document.querySelector("#matches");
const panel = document.querySelector("#found");
const count = document.querySelector("#matchCount");
const clear = document.querySelector("#clearFind");
let rows = [], index = -1, generation = 0, timer;

function select(next) {
  list.children[index]?.setAttribute("aria-selected", "false");
  index = next;
  const item = list.children[index];
  if (!item) return input.removeAttribute("aria-activedescendant");
  item.setAttribute("aria-selected", "true");
  input.setAttribute("aria-activedescendant", item.id);
  item.scrollIntoView({ block: "nearest" });
}

async function jump(tab) {
  if (!tab) return;
  try {
    const active = await chrome.tabs.update(tab.id, { active: true });
    await chrome.windows.update(active.windowId, { focused: true });
    window.close();
  } catch {
    await search();
    count.textContent = "That tab is no longer available. Try another result.";
  }
}

async function search(keep = false) {
  const token = ++generation;
  const query = input.value.trim().toLowerCase();
  const previous = keep ? rows[index]?.id : null;
  panel.hidden = clear.hidden = !query;
  input.setAttribute("aria-expanded", String(Boolean(query)));
  if (!keep) {
    rows = [];
    list.replaceChildren();
    select(-1);
    count.textContent = "Searching…";
  }
  if (!query) return;
  const words = query.split(/\s+/);
  let tabs;
  try {
    tabs = await chrome.tabs.query({ windowType: "normal" });
  } catch {
    if (token === generation) count.textContent = "Couldn’t search tabs. Please retry.";
    return;
  }
  if (token !== generation) return;
  rows = [];
  const fragment = document.createDocumentFragment();
  for (const tab of tabs) {
    if (tab.incognito !== chrome.extension.inIncognitoContext) continue;
    let host = "";
    try { host = new URL(tab.url || tab.pendingUrl).hostname; } catch {}
    const title = tab.title || host || "Untitled";
    const text = (title + " " + host).toLowerCase();
    if (!words.every(word => text.includes(word))) continue;
    const item = document.createElement("div");
    item.id = "match-" + tab.id;
    item.setAttribute("role", "option");
    const name = document.createElement("b");
    name.textContent = title;
    const detail = document.createElement("small");
    detail.textContent = [host, tab.pinned && "Pinned", tab.groupId >= 0 && "Grouped"].filter(Boolean).join(" · ");
    item.append(name, detail);
    item.onclick = () => jump(tab);
    fragment.append(item);
    rows.push(tab);
  }
  list.replaceChildren(fragment);
  count.textContent = rows.length ? rows.length + (rows.length === 1 ? " tab" : " tabs") + " · ↑ ↓ select · Enter opens" : "No matching tabs. Try a different title or site.";
  select(rows.length ? Math.max(0, rows.findIndex(tab => tab.id === previous)) : -1);
}

function reset() {
  input.value = "";
  search();
  input.focus();
}
clear.onclick = reset;
input.oninput = () => search();
input.onkeydown = event => {
  if (event.isComposing) return;
  if (event.key === "Escape" && input.value) {
    event.preventDefault();
    reset();
  } else if (event.key === "Enter") {
    event.preventDefault();
    jump(rows[index]);
  } else if (rows.length && ["ArrowDown", "ArrowUp"].includes(event.key)) {
    event.preventDefault();
    select((index + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
  }
};
function refresh() {
  if (panel.hidden) return;
  clearTimeout(timer);
  timer = setTimeout(() => search(true), 100);
}
for (const event of [chrome.tabs.onCreated, chrome.tabs.onRemoved, chrome.tabs.onAttached,
  chrome.tabs.onReplaced, chrome.tabs.onMoved]) event.addListener(refresh);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (["title", "url", "pinned", "groupId"].some(key => key in change)) refresh();
});
