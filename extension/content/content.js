// Chrome returns the final expression to scripting.executeScript in the popup.
(() => {
  const clean = (value, limit) => (value || "").replace(/\s+/g, " ").trim().slice(0, limit);
  const description = clean(
    document.querySelector('meta[name="description" i]')?.content ||
    document.querySelector('meta[property="og:description" i]')?.content, 320
  );
  const headings = new Set();
  for (const heading of document.querySelectorAll("h1, h2, h3")) {
    if (heading.closest('form, [contenteditable], [aria-hidden="true"], [hidden]') ||
        heading.querySelector("form, input, textarea, select, [contenteditable]") ||
        !heading.getClientRects().length || getComputedStyle(heading).visibility !== "visible") continue;
    const text = clean(heading.innerText, 120);
    if (text) headings.add(text);
    if (headings.size === 6) break;
  }
  return { address: location.origin + location.pathname, description, headings: [...headings] };
})();
