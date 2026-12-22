import { preferences } from "./preferences.js";

import { cluster, consolidate, groupKey } from "./engine.js";
import { optionalEngine } from "./optionalEngine.js";

function clean(value, limit) {
  return (value || "").replace(/\S*@\S*|(?:https?:\/\/|www\.)\S+/gi, "[redacted]")
    .trim().slice(0, limit);
}

export function previewTab(tab, result) {
  if (["Paused", "Loading", "Navigating", "Excluded"].includes(result.state)) return null;
  const item = { id: tab.id, title: clean(tab.title, 200) || "[redacted]" };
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
    if (typeof group?.name !== "string" || !group.name.trim() ||
        !Array.isArray(group.tab_ids) || !group.tab_ids.length) throw invalid;
    for (const id of group.tab_ids) if (!remaining.delete(id)) throw invalid;
  }
  for (const id of data.ungrouped_tab_ids) if (!remaining.delete(id)) throw invalid;
  if (remaining.size) throw invalid;
  return data;
}

export async function requestPreview(tabs, signal, settings = preferences, windowId) {
  const payload = { tabs };
  if (settings.maxGroups !== 10) payload.max_groups = settings.maxGroups;
  if (settings.projects.length) payload.project_names = settings.projects;
  const run = settings.usePython === true && optionalEngine ? optionalEngine.cluster : cluster;
  const raw = validatePreview(await run(payload, signal), tabs);
  const data = run === cluster ? raw : consolidate(raw.groups, raw.ungrouped_tab_ids);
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
  return { ...data, groups, selected_k: groups.length, ...(conflicts.length ? { conflicts } : {}) };
}
