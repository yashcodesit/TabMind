import { celebrate } from "../effects.js";
import { colors, defaults, preferences, ready, validatePreferences } from "../services/preferences.js";
import { optionalEngine } from "../services/optionalEngine.js";

const field = id => document.getElementById(id);
if (optionalEngine) {
  field("engineLabel").textContent = optionalEngine.label;
  field("engineDisclosure").textContent = optionalEngine.disclosure;
  field("engineSettings").hidden = false;
}
const numbers = ["threshold", "maxGroups", "minSize"];
const lists = ["excluded", "projects", "neverReload"];
const privacy = ["strictPrivacy", "backgroundScan", "cachePages"];
const status = field("status");
for (const color of colors) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.value = color;
  input.style.setProperty("--color", "color-mix(in srgb, " + color + " 75%, #356356)");
  label.append(input, color[0].toUpperCase() + color.slice(1));
  field("palette").append(label);
}
const swatches = [...document.querySelectorAll("#palette input")];

function display(p) {
  field("usePython").checked = p.usePython;
  for (const key of privacy) field(key).checked = p[key];
  field("automatic").checked = p.automatic;
  field("autoMerge").checked = p.autoMerge;
  for (const key of numbers) field(key).value = p[key];
  for (const key of lists) field(key).value = p[key].join("\n");
  for (const box of swatches) box.checked = p.palette.includes(box.value);
}

await ready;
display(preferences);
const form = document.querySelector("form");
form.oninput = () => {
  status.className = "";
  status.textContent = "Unsaved changes";
};
field("reset").onclick = () => {
  display(defaults);
  form.oninput();
};
form.onsubmit = async event => {
  event.preventDefault();
  try {
    const input = { usePython: field("usePython").checked, automatic: field("automatic").checked,
      autoMerge: field("autoMerge").checked,
      palette: swatches.filter(box => box.checked).map(box => box.value) };
    for (const key of numbers) input[key] = field(key).valueAsNumber;
    for (const key of lists) input[key] = field(key).value.split("\n").map(s => s.trim()).filter(Boolean);
    for (const key of privacy) input[key] = field(key).checked;
    const next = validatePreferences(input);
    if (next.usePython && !next.strictPrivacy) {
      const code = field("pairing").value.trim() || (await chrome.storage.session.get("pairing")).pairing;
      if (!/^[a-f0-9]{64}$/.test(code || "")) throw new Error("Enter the pairing code from the running server.");
      await chrome.storage.session.set({ pairing: code });
    } else {
      await chrome.storage.session.remove("pairing");
    }
    field("pairing").value = "";
    await chrome.storage.local.set({ preferences: next });
    display(next);
    status.className = "saved";
    status.textContent = "Preferences saved";
    celebrate(field("save"));
  } catch (error) {
    status.className = "error";
    status.textContent = error.message;
  }
};

async function showGrants() {
  const { origins = [] } = await chrome.permissions.getAll();
  const grants = field("grants");
  grants.replaceChildren();
  if (!origins.length) grants.textContent = "No websites allowed";
  for (const origin of origins) {
    const row = document.createElement("div");
    row.className = "row";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.onclick = async () => {
      if (!await chrome.permissions.remove({ origins: [origin] })) status.textContent = "Review access in your browser.";
    };
    row.append(origin, remove);
    grants.append(row);
  }
}
chrome.permissions.onRemoved.addListener(showGrants);
chrome.permissions.onAdded.addListener(showGrants);
await showGrants();

field("clearData").onclick = async () => {
  if (!confirm("Clear preferences, pairing, page details, Undo history and website permissions? tab groups will stay.")) return;
  try {
    const { origins } = await chrome.permissions.getAll();
    if (origins?.length && !await chrome.permissions.remove({ origins })) throw new Error();
    await chrome.storage.local.clear();
    await chrome.storage.session.clear();
    localStorage.clear();
    location.reload();
  } catch {
    status.textContent = "Could not finish clearing data. Review website permissions in your browser.";
  }
};
