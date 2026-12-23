import { preferences, ready } from "./preferences.js";
import { eligibleTab, readPage } from "./tabService.js";
import { previewTab, requestPreview } from "./preview.js";
import { changeGroups } from "./grouping.js";
import { supportedGroups, needsCategory } from "./routing.js";

const jobs = new Map();
const merges = new Map();
const reviews = new Map();
export const autoKey = id => "automation:" + id;

// Single-page apps often update the URL before the new title. Wait for both
// to settle and handle simultaneous changes in one window as one Undo.
export function reviewTopic({ id, windowId, groupId, incognito, url }) {
  if (incognito || groupId < 0) return;
  const job = reviews.get(windowId) || { tabs: new Map() };
  job.tabs.set(id, groupId);
  clearTimeout(job.timer);
  const timer = setTimeout(async () => {
    const key = autoKey(windowId);
    try {
      await ready;
      const settings = preferences;
      const valid = () => reviews.get(windowId)?.timer === timer && preferences === settings &&
        (settings.automatic || settings.autoMerge);
      if (!valid() || (await chrome.storage.session.get(key))[key]?.paused || !valid()) return;
      // Grouped pages are excluded from ordinary scans. Only use a fresh
      // category for this review, with the same permission and privacy gates.
      const metadata = new Map();
      if (settings.backgroundScan && !settings.strictPrivacy) {
        const queue = [...job.tabs];
        async function readNext() {
          while (queue.length && valid()) {
            const [id, groupId] = queue.pop();
            const raw = await chrome.tabs.get(id).catch(() => null);
            if (!raw || raw.groupId !== groupId || raw.windowId !== windowId ||
                raw.frozen || raw.pendingUrl || !valid()) continue;
            const tab = eligibleTab({ ...raw, groupId:-1 });
            if (!tab?.available || !needsCategory(tab.title)) continue;
            const result = await readPage(tab);
            if (result.signal) metadata.set(id, { signal:result.signal });
          }
        }
        await Promise.all(Array.from({ length:Math.min(4, queue.length) }, readNext));
      }
      if (!valid()) return;
      const result = await changeGroups({ type:"REVIEW_TOPIC", windowId, groups:job.tabs, metadata }, valid);
      if (result && valid()) await chrome.storage.session.set({ [key]: result });
    } catch {
      // Tabs can be closed or moved while their titles settle.
    } finally {
      if (reviews.get(windowId)?.timer === timer) reviews.delete(windowId);
    }
  }, /\/(?:results|search)(?:[/?#]|$)/i.test(url) ? 3500 : 1700);
  job.timer = timer;
  reviews.set(windowId, job);
}

// Separate from the four-second ML timer and its minimum tab count.
export function scheduleMerge(id) {
  if (!Number.isInteger(id) || id < 0) return;
  clearTimeout(merges.get(id));
  merges.set(id, setTimeout(async () => {
    const key = autoKey(id);
    const timer = merges.get(id);
    try {
      await ready;
      const settings = preferences;
      const valid = () => (settings.autoMerge || settings.automatic) &&
        settings === preferences && merges.get(id) === timer;
      if (!valid() || (await chrome.storage.session.get(key))[key]?.paused || !valid()) return;
      const result = await changeGroups({ type: "MAINTAIN_GROUPS", windowId: id }, valid);
      if (valid() && result) await chrome.storage.session.set({ [key]: result });
    } catch {
      // A closing window or active tab drag can interrupt a merge. Retry on the next change.
    } finally {
      if (merges.get(id) === timer) merges.delete(id);
    }
  }, 850));
}

export function cancelAuto(id) {
  clearTimeout(reviews.get(id)?.timer);
  reviews.delete(id);
  clearTimeout(merges.get(id));
  merges.delete(id);
  cancelPreview(id);
}

function cancelPreview(id) {
  const job = jobs.get(id);
  if (!job) return;
  clearTimeout(job.timer);
  job.controller.abort();
  jobs.delete(id);
}

export function cancelAll() {
  for (const id of reviews.keys()) cancelAuto(id);
  for (const id of merges.keys()) cancelAuto(id);
  for (const id of jobs.keys()) cancelAuto(id);
}

export async function scheduleAuto(tab, read) {
  await ready;
  const id = tab.windowId;
  if (!preferences.automatic || tab.incognito || !eligibleTab(tab)) return;
  cancelPreview(id);
  const controller = new AbortController();
  const timer = setTimeout(async () => {
    try {
      await runAuto(id, read, controller.signal);
    } catch {
      if (!controller.signal.aborted) await chrome.storage.session.set({
        [autoKey(id)]: { text: "Automatic grouping failed. Try Preview groups." }
      });
    } finally {
      if (jobs.get(id)?.controller === controller) jobs.delete(id);
    }
  }, 4000);
  jobs.set(id, { timer, controller });
}

export async function runAuto(windowId, read, signal) {
  const settings = preferences;
  const key = autoKey(windowId);
  const valid = () => !signal.aborted && settings === preferences && settings.automatic;
  if (!valid() || (await chrome.storage.session.get(key))[key]?.paused) return;
  const candidates = (await chrome.tabs.query({ windowId }))
    .filter(t => !t.incognito && !t.pendingUrl && eligibleTab(t));
  const minimum = Math.max(settings.threshold, settings.minSize);
  if (!valid() || candidates.length < minimum || candidates.length > 500) return;
  const tabs = (await Promise.all(candidates.map(async raw => {
    const tab = eligibleTab(raw);
    return tab && previewTab(tab, await read(tab.id));
  }))).filter(Boolean);
  if (!valid() || tabs.length < minimum) return;

  // Recheck page identity on both sides of the network request.
  async function current() {
    const now = new Map((await chrome.tabs.query({ windowId })).map(t => [t.id, t]));
    return valid() && candidates.every(old => {
      const tab = now.get(old.id);
      return tab && eligibleTab(tab) && !tab.pendingUrl && tab.url === old.url && tab.title === old.title;
    });
  }
  if (!await current()) return;
  const data = await requestPreview(tabs, signal, settings, windowId, true);
  const hosts = new Map(candidates.map(raw => [raw.id, eligibleTab(raw)?.host]));
  const suggestions = settings.strictPrivacy || settings.usePython ? data.groups : supportedGroups(data.groups, tabs, settings.projects, hosts);
  const groups = suggestions.filter(g => g.tab_ids.length >= Math.max(2, settings.minSize) &&
    !/^Other Tabs( \(\d+\))?$/.test(g.name));
  if (!groups.length || !await current()) return;
  const result = await changeGroups({ type: "APPLY_GROUPS", windowId, groups }, valid);
  if (valid()) await chrome.storage.session.set({ [key]: { text: result.text } });
}
