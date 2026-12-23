import { eligibleTab } from "./tabService.js";
import { groupKey } from "./engine.js";
import { conflictsWithTopic } from "./routing.js";
import { mergePlans } from "./maintenance.js";
import { routingMetadata } from "./metadataCache.js";
import { groupColor, preferences, ready } from "./preferences.js";

export const undoKey = windowId => "undo:" + windowId;
const busy = new Set();
const query = windowId => chrome.tabs.query({ windowId });
const layout = tabs => tabs.map(t => [t.id, t.groupId, t.pinned]);

// Keep a bounded per-window history. Each operation may checkpoint many times.
async function history(windowId) {
  const key = undoKey(windowId);
  const last = (await chrome.storage.session.get(key))[key];
  if (!last) return [];
  const { previous = [], ...item } = last;
  return [item, ...previous.slice(0, 3)];
}

async function popUndo(windowId, record) {
  const key = undoKey(windowId);
  const [next, ...previous] = record.previous || [];
  if (next) await chrome.storage.session.set({ [key]: { ...next, previous } });
  else await chrome.storage.session.remove(key);
}

function available(tabs, ids) {
  const free = new Set(tabs.filter(t => !t.pendingUrl && eligibleTab(t)).map(t => t.id));
  return ids.every(id => free.has(id));
}

// Walk backwards, inserting only released tabs just before their original neighbor.
// Existing groups and pinned tabs are anchors and never targets of tabs.move.
async function restoreOrder(windowId, before, released) {
  const tabs = await query(windowId);
  const order = tabs.map(t => t.id);
  if (order.length !== before.length || !before.every(id => order.includes(id))) return false;
  // Fast path for one uninterrupted block. Place each prefix in final order
  // from the left. No member can start before its destination in this pass.
  const start = before.findIndex(id => released.has(id));
  const end = start + released.size;
  if (start >= 0 && before.every((id, i) => i >= start && i < end
    ? released.has(id) && released.has(order[i]) : id === order[i])) {
    let current = tabs;
    for (let i = start; i < end; i += 64) {
      const ids = before.slice(i, Math.min(i + 64, end));
      if (current.length !== before.length || current.some((t, j) =>
        j < i || j >= end ? t.id !== before[j] : !released.has(t.id) || t.pinned || t.groupId !== -1)) return false;
      if (ids.every((id, offset) => current[i + offset].id === id)) continue;
      await chrome.tabs.move(ids, { index: i });
      current = await query(windowId);
    }
    return current.length === before.length && current.every((t, i) => t.id === before[i]);
  }
  let next;
  for (const id of before.slice().reverse()) {
    if (released.has(id)) {
      const from = order.indexOf(id);
      order.splice(from, 1);
      const index = next === undefined ? order.length : order.indexOf(next);
      if (from !== index) {
        const tab = await chrome.tabs.get(id);
        if (tab.windowId !== windowId || tab.index !== from || tab.pinned || tab.groupId !== -1) return false;
        await chrome.tabs.move(id, { index });
      }
      order.splice(index, 0, id);
    }
    next = id;
  }
  const final = await query(windowId);
  return final.length === before.length && final.every((t, i) => t.id === before[i]);
}

async function maintain(windowId, valid) {
  const read = async () => {
    const groups = await chrome.tabGroups.query({ windowId });
    const tabs = await query(windowId);
    if (!groups.length) return { tabs, plans: [] };
    const pages = tabs.flatMap(raw => {
      const page = eligibleTab(raw);
      return page && !raw.pendingUrl ? [{ raw, site: page.site }] : [];
    });
    const metadata = await routingMetadata(pages).catch(() => new Map());
    return { tabs, plans: mergePlans(tabs, groups, metadata, preferences.autoMerge) };
  };
  const { tabs, plans } = await read();
  if (!plans.length) return;
  const record = { previous: await history(windowId), before: tabs.map(t => t.id), merges: [] };
  for (const plan of plans) {
    const latest = await read();
    if (!(preferences.autoMerge || preferences.automatic) || !valid()) break;
    if (!latest.plans.some(p => JSON.stringify(p) === JSON.stringify(plan))) continue;
    await chrome.tabs.group({ groupId: plan.target, tabIds: plan.ids });
    record.merges.push(plan);
    record.after = layout(await query(windowId));
    try {
      await chrome.storage.session.set({ [undoKey(windowId)]: record });
    } catch {
      await undoMerge(windowId, record);
      throw new Error("Could not save merge undo");
    }
  }
  if (record.merges.length) return { text: "Moved " +
    record.merges.reduce((n, p) => n + p.ids.length, 0) + " tabs into existing groups." };
}

async function undoMerge(windowId, record) {
  const current = await query(windowId);
  const unchanged = JSON.stringify(layout(current)) === JSON.stringify(record.after);
  const destinations = await chrome.tabGroups.query({ windowId });
  const safe = record.merges.every(p => destinations.some(g => g.id === p.target && !g.shared)
    && p.ids.every(id => current.some(t => t.id === id && t.groupId === p.target &&
      !t.pendingUrl && eligibleTab({ ...t, groupId: -1 }))));
  if (!safe) return { text: "Groups changed. Kept your changes." };
  const ids = record.merges.flatMap(p => p.ids);
  await chrome.tabs.ungroup(ids);
  const ordered = unchanged && await restoreOrder(windowId, record.before, new Set(ids));
  for (const { sources } of record.merges) {
    for (const { ids, ...style } of sources) {
      if (!available(await query(windowId), ids)) continue;
      const id = await chrome.tabs.group({ tabIds: ids, createProperties: { windowId } });
      await chrome.tabGroups.update(id, style);
    }
  }
  await popUndo(windowId, record);
  return { text: ordered ? "Grouping undone. Original groups restored." : "Grouping undone. Kept later tab changes." };
}

async function detachChanged(windowId, changed, valid, metadata) {
  const previous = await history(windowId);
  const groups = await chrome.tabGroups.query({ windowId });
  const tabs = await query(windowId);
  const detached = [];
  for (const {id, title, color, collapsed, shared} of groups) {
    if (!title || shared || preferences.projects.some(name => groupKey(name) === groupKey(title))) continue;
    const members = tabs.filter(tab => tab.groupId === id);
    if (members.some(t => t.pendingUrl || !eligibleTab({ ...t, groupId:-1 }))) continue;
    const ids = members.filter(t => changed.get(t.id) === id && !t.discarded && !t.frozen &&
      t.status === "complete" && conflictsWithTopic(groupKey(title), eligibleTab({ ...t, groupId:-1 }).title, metadata?.get(t.id)?.signal))
      .map(t => t.id);
    if (ids.length) detached.push({ id, ids, title, color, collapsed });
  }
  if (!detached.length || !valid()) return;
  // Score changed pages as loose without first moving them in the browser.
  // Never use a departing member as evidence for its old group.
  const departing = new Set(detached.flatMap(g => g.ids));
  const projected = tabs.filter(t => t.groupId >= 0)
    .map(t => departing.has(t.id) ? { ...t, groupId:-1 } : t);
  const destinations = new Map();
  for (const plan of mergePlans(projected, groups, metadata, false)) {
    for (const id of plan.ids) destinations.set(id, plan.target);
  }
  const batches = new Map();
  for (const id of departing) {
    const target = destinations.get(id) ?? -1;
    if (!batches.has(target)) batches.set(target, []);
    batches.get(target).push(id);
  }
  const record = { previous, detached: [], moves: [] };
  const moved = new Set();
  for (const [target, ids] of batches) {
    if (!valid()) break;
    if (target === -1) await chrome.tabs.ungroup(ids);
    else await chrome.tabs.group({ groupId:target, tabIds:ids });
    for (const id of ids) moved.add(id);
    record.moves.push({target, ids});
    record.detached = detached.map(group => ({ ...group, ids:group.ids.filter(id => moved.has(id)) }))
      .filter(group => group.ids.length);
    try {
      await chrome.storage.session.set({ [undoKey(windowId)]: record });
    } catch {
      await restoreDetached(windowId, record);
      throw new Error("Could not save topic change");
    }
  }
  if (moved.size) return { text: "Topic changed. Updated " + moved.size + (moved.size === 1 ? " tab." : " tabs.") };
}

async function restoreDetached(windowId, record) {
  const groups = await chrome.tabGroups.query({windowId});
  const tabs = await query(windowId);
  const expected = new Map();
  for (const {target, ids} of record.moves || []) {
    for (const id of ids) expected.set(id, target);
  }
  const safe = tab => !tab.pendingUrl && eligibleTab({ ...tab, groupId:-1 });
  for (const { id, ids, title } of record.detached) {
    const target = groups.find(g => g.id === id);
    const unchanged = ids.every(tabId => {
      const current = expected.get(tabId) ?? -1;
      return tabs.some(t => t.id === tabId && t.groupId === current && safe(t)) &&
        (current === -1 || groups.some(g => g.id === current && !g.shared));
    });
    if (!unchanged || (target && (target.shared || target.title !== title ||
        tabs.some(t => t.groupId === id && !safe(t)))) ||
        (!target && groups.some(g => groupKey(g.title) === groupKey(title)))) {
      return { text:"Tabs changed. Kept your changes." };
    }
  }
  for (const { id, ids, ...style } of record.detached) {
    if (groups.some(g => g.id === id)) await chrome.tabs.group({ groupId:id, tabIds:ids });
    else {
      const restored = await chrome.tabs.group({ createProperties:{windowId}, tabIds:ids });
      await chrome.tabGroups.update(restored, style);
    }
  }
  await popUndo(windowId, record);
  return { text:"Grouping undone. Restored previous group membership." };
}

async function undo(windowId, record) {
  if (!record) return { text: "No grouping to undo in this window." };
  if (record.detached) return restoreDetached(windowId, record);
  if (record.merges) return undoMerge(windowId, record);
  const current = await query(windowId);
  const unchanged = JSON.stringify(layout(current)) === JSON.stringify(record.after);
  const released = new Set();
  let skipped = false;
  for (const group of record.created) {
    const members = (unchanged ? current : await query(windowId)).filter(tab => tab.groupId === group.id);
    if (!members.length) continue;
    // Leave a group alone if the user added tabs to it.
    if (members.some(t => t.pinned || !group.ids.includes(t.id))) {
      skipped = true;
      continue;
    }
    const ids = members.map(t => t.id);
    if (!unchanged) await chrome.tabs.ungroup(ids);
    for (const id of ids) released.add(id);
  }
  if (unchanged && released.size) await chrome.tabs.ungroup([...released]);
  const restored = unchanged && !skipped && await restoreOrder(windowId, record.before, released);
  await popUndo(windowId, record);
  return { text: restored ? "Grouping undone. Original order restored."
    : "Ungrouped " + released.size + " tabs. Kept later changes and skipped order restoration." };
}

async function apply(windowId, groups, valid) {
  const settings = preferences;
  if (!Array.isArray(groups) || !groups.length || groups.length > settings.maxGroups ||
      groups.some(g => !g.name?.trim() || !Array.isArray(g.tab_ids) || g.tab_ids.length < settings.minSize)) {
    return { text: "Preview groups again." };
  }
  const ids = groups.flatMap(g => g.tab_ids);
  const names = new Set(groups.map(g => groupKey(g.name)));
  if (names.size !== groups.length ||
      (await chrome.tabGroups.query({ windowId })).some(g => names.has(groupKey(g.title)))) {
    return { text: "A group with that name already exists. Preview again." };
  }
  const initial = await query(windowId);
  if (new Set(ids).size !== ids.length || !available(initial, ids)) {
    return { text: "Tabs changed. Preview groups again." };
  }
  const record = { previous: await history(windowId), before: initial.map(t => t.id), created: [] };
  const save = async () => {
    record.after = layout(await query(windowId));
    await chrome.storage.session.set({ [undoKey(windowId)]: record });
  };
  try {
    for (const [index, group] of groups.entries()) {
      if (!available(await query(windowId), group.tab_ids) || preferences !== settings || !valid()) break;
      const id = await chrome.tabs.group({ tabIds: group.tab_ids, createProperties: { windowId } });
      record.created.push({ id, ids: group.tab_ids });
      await save();
      await chrome.tabGroups.update(id, { title: group.name, color: groupColor(index) });
    }
    if (record.created.length === groups.length) {
      const count = groups.length;
      return { text: "Organized " + ids.length + (ids.length === 1 ? " tab" : " tabs") +
        " into " + count + (count === 1 ? " group." : " groups.") };
    }
  } catch {
    // Chrome can reject an operation during a drag or navigation. Keep partial work undoable.
    if (record.created.length) {
      try {
        await save();
      } catch {
        await undo(windowId, record);
        return { text: "Could not save Undo. Reversed the new grouping." };
      }
    }
  }
  return { text: record.created.length ? "Grouping interrupted. Use Undo to reverse the changes."
    : "Could not group tabs. Preview again." };
}

export async function changeGroups({ type, windowId, groups, metadata }, valid = () => true) {
  await ready;
  if (!Number.isInteger(windowId) || windowId < 0 || busy.has(windowId)) {
    return { text: "Window unavailable or busy. Try again." };
  }
  busy.add(windowId);
  try {
    if (type === "REVIEW_TOPIC") return await detachChanged(windowId, groups, valid, metadata);
    if (type === "MAINTAIN_GROUPS") return await maintain(windowId, valid);
    if (type === "APPLY_GROUPS") return await apply(windowId, groups, valid);
    const key = undoKey(windowId);
    return await undo(windowId, (await chrome.storage.session.get(key))[key]);
  } finally {
    busy.delete(windowId);
  }
}
