import { preferences } from "./preferences.js";

const endpoint = "http://127.0.0.1:8000/cluster";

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
  const invalid = new Error("Unexpected preview. Check the TabMind API version and retry.");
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

export async function requestPreview(tabs, signal, settings = preferences) {
  const payload = { tabs };
  if (settings.maxGroups !== 10) payload.max_groups = settings.maxGroups;
  if (settings.projects.length) payload.project_names = settings.projects;
  const timeout = AbortSignal.timeout(30000);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "application/json" },
      credentials: "omit", redirect: "error", cache: "no-store",
      body: JSON.stringify(payload), signal: AbortSignal.any([signal, timeout])
    });
  } catch {
    throw new Error(timeout.aborted ? "Preview timed out. Try again with fewer tabs."
      : "Cannot reach the local API. Start python -m backend.app in the project environment and retry. Check the extension ID if it’s running.");
  }
  if (!response.ok) throw new Error(response.status === 422
    ? "The API rejected this scan. Check the API version and rescan."
    : "Local API error (" + response.status + "). Check the server and retry.");
  const data = validatePreview(await response.json().catch(() => null), tabs);
  if (data.groups.length > settings.maxGroups) throw new Error("Check the local API version.");
  const groups = data.groups.filter(group => group.tab_ids.length >= settings.minSize);
  const small = data.groups.filter(group => group.tab_ids.length < settings.minSize);
  return { ...data, groups, selected_k: groups.length,
    ungrouped_tab_ids: [...data.ungrouped_tab_ids, ...small.flatMap(group => group.tab_ids)] };
}
