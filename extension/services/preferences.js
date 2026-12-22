import { optionalEngine } from "./optionalEngine.js";

export const colors = ["green", "purple", "orange", "blue", "pink", "cyan", "yellow", "red", "grey"];
export const defaults = {
  usePython: false, automatic: false, autoMerge: false, maxGroups: 10, minSize: 1, threshold: 2,
  strictPrivacy: false, backgroundScan: true, cachePages: true, neverReload: [],
  excluded: [], projects: [], palette: colors
};

function hostname(input) {
  const value = input.trim().replace(/^\*\./, "");
  let url;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value); } catch {}
  if (!url || url.username || url.password || /[\s*\\]/.test(value) ||
      (/^[a-z]+:\/\//i.test(value) && !/^https?:\/\//i.test(value)) ||
      !url.hostname || url.hostname.includes("..") || url.hostname.startsWith(".")) {
    throw new Error("Enter a valid website or hostname, one per line.");
  }
  return url.hostname.replace(/\.$/, "");
}

export function validatePreferences(input) {
  const p = { ...defaults, ...input };
  for (const [value, min, max] of [[p.maxGroups, 2, 10], [p.minSize, 1, 500], [p.threshold, 2, 500]]) {
    if (!Number.isInteger(value) || value < min || value > max) throw new Error("Check the number limits.");
  }
  const excluded = [...new Set(p.excluded.map(hostname))];
  const projects = [...new Set(p.projects.map(name => name.trim()))];
  if (projects.length > 50 || projects.some(name => [...name].length > 32 ||
      !/^\p{L}[\p{L}\p{M}\p{N}]*(?:[ -]\p{L}[\p{L}\p{M}\p{N}]*)?$/u.test(name))) {
    throw new Error("Use up to 50 project names, each one or two words and at most 32 characters.");
  }
  const palette = colors.filter(color => p.palette.includes(color));
  if (!palette.length) throw new Error("Select at least one group color.");
  return { strictPrivacy: p.strictPrivacy === true, backgroundScan: p.backgroundScan === true,
    cachePages: p.cachePages === true, neverReload: [...new Set(p.neverReload.map(hostname))],
    usePython: Boolean(optionalEngine) && p.usePython === true,
    automatic: p.automatic === true, autoMerge: p.autoMerge === true, maxGroups: p.maxGroups, minSize: p.minSize,
    threshold: p.threshold, excluded, projects, palette };
}

export function excludedHost(host, rules = preferences.excluded) {
  const name = host.toLowerCase().replace(/\.$/, "");
  return rules.some(site => name === site || name.endsWith("." + site));
}

// A separate copy lives in each extension context. Register before the initial read.
export let preferences = defaults;
const storage = globalThis.chrome?.storage;
storage?.onChanged?.addListener((changes, area) => {
  if (area === "local" && changes.preferences) {
    preferences = validatePreferences(changes.preferences.newValue);
  }
});
export const ready = storage?.local ? storage.local.get("preferences").then(result => {
  if (preferences === defaults) preferences = validatePreferences(result.preferences);
}) : Promise.resolve();

export function canReload(tab) {
  if (preferences.strictPrivacy || !tab?.url) return false;
  return !excludedHost(new URL(tab.url).hostname, preferences.neverReload);
}

export function groupColor(index) {
  const palette = preferences.palette;
  return palette[index % palette.length];
}
