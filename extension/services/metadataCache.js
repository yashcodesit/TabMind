// One bounded snapshot per tab. Never persist a raw URL or page body.
const key = id => "metadata:" + id;
const active = new Map();

export function beginRead(id) {
  const token = {};
  active.set(id, token);
  return () => active.get(id) === token;
}

export function endRead(id) {
  active.delete(id);
}

export async function forget(id) {
  active.delete(id);
  await chrome.storage.session.remove(key(id));
}

export async function forgetAll() {
  active.clear();
  const entries = await chrome.storage.session.get(null);
  const keys = Object.keys(entries).filter(name => name.startsWith("metadata:"));
  if (keys.length) await chrome.storage.session.remove(keys);
}

async function identity(url) {
  const bytes = new TextEncoder().encode(url);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).join(".");
}

function clean(text, limit) {
  return text.replace(/\S*@\S*|(?:https?:\/\/|www\.)\S+/gi, "[redacted]").trim().slice(0, limit);
}

export async function saveMetadata(raw, result, current) {
  const snapshot = {
    page: await identity(raw.url),
    savedAt: Date.now(),
    description: clean(result.description || "", 320),
    headings: result.headings.slice(0, 6).map(text => clean(text, 120))
  };
  if (current()) await chrome.storage.session.set({ [key(raw.id)]: snapshot });
}

export async function cachedMetadata(raw, site) {
  try {
    if (raw.pendingUrl || !await chrome.permissions.contains({ origins: [site] })) return null;
    const name = key(raw.id);
    const entry = (await chrome.storage.session.get(name))[name];
    if (!entry || entry.page !== await identity(raw.url)) return null;
    return {
      state: "Cached", savedAt: entry.savedAt,
      description: entry.description, headings: entry.headings
    };
  } catch {
    // Storage availability must not block a title-based preview.
    return null;
  }
}
