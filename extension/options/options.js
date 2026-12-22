import { colors, defaults, preferences, ready, validatePreferences } from "../services/preferences.js";
import { optionalEngine } from "../services/optionalEngine.js";

const field = id => document.getElementById(id);
if (optionalEngine) {
  field("engineLabel").textContent = optionalEngine.label;
  field("engineDisclosure").textContent = optionalEngine.disclosure;
  field("engineSettings").hidden = false;
}
const numbers = ["threshold", "maxGroups", "minSize"];
const lists = ["excluded", "projects"];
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
    const next = validatePreferences(input);
    await chrome.storage.local.set({ preferences: next });
    display(next);
    status.className = "saved";
    status.textContent = "Preferences saved";
  } catch (error) {
    status.className = "error";
    status.textContent = error.message;
  }
};
