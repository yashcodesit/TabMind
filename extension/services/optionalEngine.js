const endpoint = "http://127.0.0.1:8000/cluster";

async function cluster(payload, signal) {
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
      : "Cannot reach the local API. Turn off Python in Grouping preferences or start python -m backend.app and check the extension ID.");
  }
  if (!response.ok) throw new Error(response.status === 422
    ? "The API rejected this scan. Check the API version and rescan."
    : "Local API error (" + response.status + "). Check the server and retry.");
  return response.json().catch(() => null);
}

// The public package replaces this developer-only adapter with null.
export const optionalEngine = {
  cluster,
  label: "Use local Python instead of JavaScript",
  hint: "Send titles and available page details to the local Python API.",
  disclosure: "Off by default. When enabled, previews and automatic grouping send eligible tab IDs, titles, descriptions, headings and project names to your local server at 127.0.0.1:8000. Only enable this with a trusted TabMind server."
};
