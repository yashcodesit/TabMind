// Isolated top-frame script. Never inspect input values or listen for typing.
(() => {
  const sensitive = 'form, input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"]';
  const login = 'input[type="password"], input[type="email"], input[autocomplete~="username"], input[autocomplete~="one-time-code"], input[name*="username" i], input[name*="email" i], input[autocomplete~="email"]';
  function blocked() {
    return [...document.querySelectorAll(login)].some(field =>
      field.getClientRects().length && getComputedStyle(field).visibility === "visible");
  }

  // A login dialog can disappear without navigation or a title change.
  // Observe structural changes only. Send a signal, never page text.
  if (blocked()) {
    if (!globalThis.tabMindGate) {
      let timer;
      const observer = new MutationObserver(() => {
        if (timer) return;
        timer = setTimeout(() => {
          timer = null;
          if (blocked()) return;
          observer.disconnect();
          delete globalThis.tabMindGate;
          try { chrome.runtime.sendMessage({ type: "GATE_CLEARED" }).catch(() => {}); } catch {}
        }, 250);
      });
      globalThis.tabMindGate = observer;
      observer.observe(document.documentElement, {
        subtree: true, childList: true, attributes: true,
        attributeFilter: ["class", "style", "hidden", "type"]
      });
    }
    return { paused: true };
  }

  const clean = (value, limit) => (value || "").replace(/[^\s@]+@\S*|(?:https?:\/\/|www\.)\S+|\b(?:\d[ -]?){12,19}\b|\b(?:password|token|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "[redacted]")
    .replace(/\s+/g, " ").trim().slice(0, limit);
  const description = clean(
    document.querySelector('meta[name="description" i]')?.content ||
    document.querySelector('meta[property="og:description" i]')?.content, 320
  );
  const headings = new Set();
  for (const heading of document.querySelectorAll("h1, h2, h3")) {
    if (heading.closest(sensitive + ', [aria-hidden="true"], [hidden]') ||
        heading.querySelector(sensitive) || !heading.getClientRects().length ||
        getComputedStyle(heading).visibility !== "visible") continue;
    const text = clean(heading.innerText, 120);
    if (text) headings.add(text);
    if (headings.size === 6) break;
  }
  // Return a bounded topic only. Never send a creator name or raw metadata.
  // A previous video's tags may still be present during client-side navigation.
  const published = document.querySelector('meta[property="og:title"]')?.content?.trim();
  let signal;
  if (published && document.title?.includes(published)) {
    const genre = document.querySelector('meta[itemprop="genre"],meta[property="article:section"],meta[name="category"]')?.content?.trim();
    if (/^(music|gaming|travel|fitness|shopping|finance|cooking|education|programming|sports|movies|podcast)$/i.test(genre)) {
      signal = genre.toLowerCase();
    } else if (document.querySelector('meta[property="og:type"]')?.content?.startsWith("video") &&
        /vevo$/i.test(document.querySelector('[itemprop="author"] [itemprop="name"]')?.getAttribute("content"))) {
      signal = "music";
    }
  }
  return { origin: location.origin, description, headings: [...headings], ...(signal && { signal }) };
})();
