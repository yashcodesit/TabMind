import { groupKey } from "./engine.js";
import { eligibleTab } from "./tabService.js";
import { routeTabs } from "./routing.js";

// Plan only within one window. A single protected member vetoes the whole
// source or destination, so excluded pages cannot be moved indirectly.
export function mergePlans(tabs, groups, metadata = new Map(), mergeDuplicates = true) {
  const buckets = new Map(), loose = [], members = new Map();
  for (const tab of tabs) {
    if (tab.groupId === -1) {
      const page = eligibleTab(tab);
      if (page && !tab.pendingUrl && (tab.status !== "loading" || tab.frozen || tab.discarded)) loose.push(page);
      continue;
    }
    if (!members.has(tab.groupId)) members.set(tab.groupId, []);
    members.get(tab.groupId).push(tab);
  }
  for (const group of groups) {
    const key = groupKey(group.title);
    const rows = members.get(group.id);
    if (!key || group.shared || !rows?.length || rows.some(t => t.pendingUrl)) continue;
    const pages = rows.map(t => eligibleTab({ ...t, groupId: -1 }));
    if (pages.some(page => !page)) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ ...group, members: pages, ids: rows.map(t => t.id), index: rows[0].index });
  }
  // With merging off, two identically named destinations are ambiguous.
  if (!mergeDuplicates) {
    for (const [key, bucket] of buckets) if (bucket.length > 1) buckets.delete(key);
  }
  const routes = routeTabs(buckets, loose, metadata);
  const plans = [];
  for (const [key, bucket] of buckets) {
    const numbered = g => g.title.trim().toLowerCase() !== key;
    bucket.sort((a, b) => numbered(a) - numbered(b) || a.index - b.index);
    const [target, ...sources] = bucket;
    const ids = sources.flatMap(g => g.ids);
    ids.push(...(routes.get(key) || []));
    if (ids.length) plans.push({ target: target.id, ids, sources: sources.map(
      ({ ids, title, color, collapsed }) => ({ ids, title, color, collapsed })) });
  }
  return plans;
}
