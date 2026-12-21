import { cluster } from "./engine.js";

const el = id => document.getElementById(id);
const field = el("titles"), result = el("result"), button = el("group");
const sample = ["React Hooks Tutorial", "Running Shoes Sale", "Python Internship Listings",
  "React Hooks Examples", "Running Shoes Reviews", "Python Internship Applications"];
function edit() {
  field.hidden = false;
  result.hidden = true;
  button.textContent = "Group these tabs ↗";
  el("summary").textContent = "Try it with tab titles";
  el("note").textContent = "Edit the examples or paste one title per line.";
}
el("reset").onclick = () => {
  field.value = sample.join("\n");
  edit();
};
el("reset").click();
button.onclick = () => {
  if (field.hidden) { edit(); field.focus(); return; }
  const lines = field.value.split("\n").map(t => t.trim()).filter(Boolean);
  if (!lines.length || lines.length > 50 || lines.some(t => t.length > 200)) {
    el("note").textContent = "Enter 1–50 titles, each up to 200 characters.";
    return;
  }
  const { groups, ungrouped_tab_ids } = cluster({ tabs: lines.map((title, id) => ({ title, id })) });
  el("summary").textContent = lines.length + " tabs · " + groups.length + (groups.length === 1 ? " group" : " groups");
  if (ungrouped_tab_ids.length) groups.push({ name: "Ungrouped", tab_ids: ungrouped_tab_ids });
  result.replaceChildren();
  for (const { name, tab_ids } of groups) {
    const entry = document.createElement("details");
    const heading = document.createElement("summary");
    heading.textContent = name + " · " + tab_ids.length;
    entry.append(heading);
    for (const id of tab_ids) {
      const item = document.createElement("div");
      item.textContent = lines[id];
      entry.append(item);
    }
    result.append(entry);
  }
  result.firstChild.open = true;
  field.hidden = true;
  result.hidden = false;
  button.textContent = "Edit titles";
  el("note").textContent = "Expand a group to see its tabs.";
};
