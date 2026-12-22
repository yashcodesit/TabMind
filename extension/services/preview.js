import { preferences } from "./preferences.js";
import { isLeetCode } from "./tabService.js";

import { cluster, consolidate, groupKey } from "./engine.js";
import { supportedGroups } from "./routing.js";
import { optionalEngine } from "./optionalEngine.js";

// Keep fallback hosts out of serialized previews, including the Python request.
const suspendedSites = new WeakMap();

function clean(value, limit) {
  return (value || "").replace(/[^\s@]+@\S*|(?:https?:\/\/|www\.)\S+|\b(?:\d[ -]?){12,19}\b|\b(?:password|token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "[redacted]")
    .trim().slice(0, limit);
}

export function previewTab(tab, result) {
  if (["Paused", "Loading", "Navigating", "Excluded"].includes(result.state)) return null;
  const item = { id: tab.id, title: clean(tab.title, 200) || "[redacted]" };
  // A sleeping renderer may only have a generic title. Use a local brand
  // hint without adding URLs or host fields to the optional API payload.
  if (["Frozen", "Sleeping", "Cached"].includes(result.state) && tab.host) {
    if (isLeetCode(tab.host) && !/\bleetcode(?: profile)?$/i.test(item.title)) {
      item.title = item.title.slice(0, 189) + " - LeetCode";
    } else if (!result.description && !result.headings?.length &&
      /^(dashboard|home|overview|page|loading[… .]*|new tab)$/i.test(item.title)) {
      suspendedSites.set(item, tab.host);
    }
  }
  if (["Extracted", "Cached"].includes(result.state)) {
    item.description = clean(result.description, 320);
    item.headings = (result.headings || []).map(h => clean(h, 120)).filter(Boolean).slice(0, 6);
  }
  return item;
}

export function validatePreview(data, tabs) {
  const remaining = new Set(tabs.map(tab => tab.id));
  const invalid = new Error("Unexpected preview. Reopen TabMind and retry.");
  if (data?.status !== "clustered" || !Array.isArray(data.groups) ||
      data.selected_k !== data.groups.length || !Array.isArray(data.ungrouped_tab_ids)) throw invalid;
  for (const group of data.groups) {
    if (typeof group?.name !== "string" || !group.name.trim() || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(group.name) ||
        !Array.isArray(group.tab_ids) || !group.tab_ids.length) throw invalid;
    for (const id of group.tab_ids) if (!remaining.delete(id)) throw invalid;
  }
  for (const id of data.ungrouped_tab_ids) if (!remaining.delete(id)) throw invalid;
  if (remaining.size) throw invalid;
  return data;
}

export async function requestPreview(tabs, signal, settings = preferences, windowId, automatic = false) {
  const payload = { tabs: settings.strictPrivacy ? tabs.map(({ id, title }) => ({ id, title })) : tabs };
  if (settings.maxGroups !== 10) payload.max_groups = settings.maxGroups;
  if (!settings.strictPrivacy && settings.projects.length) payload.project_names = settings.projects;
  const run = !settings.strictPrivacy && settings.usePython === true && optionalEngine ? optionalEngine.cluster : cluster;
  const raw = validatePreview(await run(payload, signal), tabs);
  const data = run === cluster ? raw : consolidate(raw.groups, raw.ungrouped_tab_ids);
  // Only rescue otherwise ungrouped, generic titles with a repeated site.
  const unmatched = new Set(data.ungrouped_tab_ids);
  const sites = new Map();
  for (const tab of tabs) {
    const site = !settings.strictPrivacy && suspendedSites.get(tab);
    if (!site || !unmatched.has(tab.id)) continue;
    if (!sites.has(site)) sites.set(site, []);
    sites.get(site).push(tab.id);
  }
  for (const [site, ids] of sites) {
    if (ids.length < Math.max(2, settings.minSize) || data.groups.length >= settings.maxGroups ||
        data.groups.some(g => groupKey(g.name) === groupKey(site))) continue;
    data.groups.push({ name: site, tab_ids: ids });
    for (const id of ids) unmatched.delete(id);
  }
  data.ungrouped_tab_ids = [...unmatched];
  if (data.groups.length > settings.maxGroups) throw new Error("Check the group limit.");
  const existing = new Set(Number.isInteger(windowId)
    ? (await chrome.tabGroups.query({ windowId })).map(g => groupKey(g.title)) : []);
  const groups = [], conflicts = [];
  for (const group of data.groups) {
    const conflict = existing.has(groupKey(group.name));
    if (conflict) conflicts.push(group.name);
    if (conflict || group.tab_ids.length < settings.minSize) data.ungrouped_tab_ids.push(...group.tab_ids);
    else groups.push(group);
  }
  if (settings.strictPrivacy) {
    if (automatic) {
      const verified = supportedGroups(groups, payload.tabs, []);
      groups.splice(0, groups.length, ...verified);
    }
    let index = 1;
    for (const group of groups) {
      while (existing.has("group " + index)) index++;
      group.name = "Group " + index++;
    }
    conflicts.length = 0;
  }
  return { ...data, groups, selected_k: groups.length, ...(conflicts.length ? { conflicts } : {}) };
}
