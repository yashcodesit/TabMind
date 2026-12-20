const byId = id => document.getElementById(id);
const organize = byId("organize");
const expand = byId("expand");
const groups = byId("groups");
const examples = byId("examples");
const settings = byId("settings");
const theme = byId("theme");
let organized = false;

function updateExpand() {
  expand.textContent = groups.querySelector("details:not([open])") ? "Expand all" : "Collapse all";
}

function groupRow(group) {
  const row = document.createElement("details");
  row.className = group.color;
  const summary = document.createElement("summary");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(icon.namespaceURI, "path");
  path.setAttribute("d", group.icon);
  icon.append(path);
  const count = document.createElement("span");
  count.textContent = group.titles.length + " tabs";
  summary.append(icon, group.name, count);
  const list = document.createElement("ul");
  for (const title of group.titles) {
    const item = document.createElement("li");
    item.textContent = title;
    list.append(item);
  }
  row.append(summary, list);
  row.addEventListener("toggle", updateExpand);
  return row;
}

function render() {
  const data = examples.checked ? sampleGroups : [];
  byId("total").textContent = data.reduce((sum, group) => sum + group.titles.length, 0);
  byId("message").textContent = data.length
    ? data.length + (organized ? " sample groups created" : " suggested groups")
    : "No sample tabs loaded";
  organize.querySelector("span").textContent = organized ? "Undo" : "Organize tabs";
  organize.disabled = !data.length;
  organize.ariaBusy = "false";
  byId("examples").disabled = false;
  document.querySelector("h2").textContent = organized ? "Sample groups" : "Group preview";
  expand.hidden = !data.length;
  groups.replaceChildren(...data.map(groupRow));
  if (!data.length) groups.textContent = "Turn on Sample tabs in Settings to try the demo.";
  updateExpand();
}

organize.onclick = () => {
  if (organized) {
    organized = false;
    render();
    return;
  }
  organize.disabled = examples.disabled = true;
  organize.ariaBusy = "true";
  organize.querySelector("span").textContent = "Organizing…";
  byId("message").textContent = "Organizing sample tabs…";
  // Simulate processing without contacting a server or modifying Chrome tabs.
  setTimeout(() => {
    organized = true;
    render();
  }, 700);
};

expand.onclick = () => {
  const open = Boolean(groups.querySelector("details:not([open])"));
  for (const row of groups.children) row.open = open;
  updateExpand();
};

settings.onclick = () => {
  const options = byId("options");
  options.hidden = !options.hidden;
  settings.setAttribute("aria-expanded", String(!options.hidden));
};
examples.onchange = () => {
  organized = false;
  render();
};
theme.value = localStorage.getItem("theme") === "dark" ? "dark" : "light";
document.documentElement.dataset.theme = theme.value;
theme.onchange = () => {
  document.documentElement.dataset.theme = theme.value;
  localStorage.setItem("theme", theme.value);
};
render();
