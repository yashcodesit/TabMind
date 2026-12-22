import { groupKey } from "./engine.js";
import { eligibleTab, isLeetCode } from "./tabService.js";

// Plan only within one window. A single protected member vetoes the whole
// source or destination, so excluded pages cannot be moved indirectly.
export function mergePlans(tabs, groups) {
  const buckets = new Map(), loose = [], members = new Map();
  for (const tab of tabs) {
    if (tab.groupId === -1) {
      if (!tab.pendingUrl && isLeetCode(eligibleTab(tab)?.host)) loose.push(tab.id);
      continue;
    }
    if (!members.has(tab.groupId)) members.set(tab.groupId, []);
    members.get(tab.groupId).push(tab);
  }
  for (const group of groups) {
    const key = groupKey(group.title);
    const rows = members.get(group.id);
    if (!key || group.shared || !rows?.length ||
        rows.some(t => t.pendingUrl || !eligibleTab({ ...t, groupId: -1 }))) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ ...group, ids: rows.map(t => t.id), index: rows[0].index });
  }
  const plans = [];
  for (const [key, bucket] of buckets) {
    const numbered = g => g.title.trim().toLowerCase() !== key;
    bucket.sort((a, b) => numbered(a) - numbered(b) || a.index - b.index);
    const [target, ...sources] = bucket;
    const ids = sources.flatMap(g => g.ids);
    if (key === "leetcode") ids.push(...loose);
    if (ids.length) plans.push({ target: target.id, ids, sources: sources.map(
      ({ ids, title, color, collapsed }) => ({ ids, title, color, collapsed })) });
  }
  return plans;
}
