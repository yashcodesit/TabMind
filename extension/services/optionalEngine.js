const endpoint = "http://127.0.0.1:8000/cluster";

const encode = text => new TextEncoder().encode(text);
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");

async function authorize(body, signal) {
  const { pairing } = await chrome.storage.session.get("pairing");
  if (!/^[a-f0-9]{64}$/.test(pairing || "")) throw new Error("Enter the Python pairing code in preferences.");
  const key = await crypto.subtle.importKey("raw", encode(pairing), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sign = async text => hex(await crypto.subtle.sign("HMAC", key, encode(text)));
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const response = await fetch("http://127.0.0.1:8000/pair?nonce=" + nonce, {
    credentials: "omit", redirect: "error", cache: "no-store", signal
  });
  const { ticket, proof } = await response.json();
  if (!response.ok || !/^[a-f0-9]{64}$/.test(ticket) || proof !== await sign("server:" + nonce + ":" + ticket)) {
    throw new Error("Python pairing failed. Check the code in preferences.");
  }
  return { "X-TabMind-Ticket": ticket, "X-TabMind-Proof": await sign("cluster:" + ticket + ":" + body) };
}

async function cluster(payload, signal) {
  const timeout = AbortSignal.timeout(30000);
  let response;
  const body = JSON.stringify(payload);
  const combined = AbortSignal.any([signal, timeout]);
  try {
    const auth = await optionalEngine.authorize(body, combined);
    response = await fetch(endpoint, {
      method: "POST", headers: { ...auth, "Content-Type": "application/json" },
      credentials: "omit", redirect: "error", cache: "no-store",
      body, signal: combined
    });
  } catch (error) {
    if (error.message === "Enter the Python pairing code in preferences." ||
        error.message === "Python pairing failed. Check the code in preferences.") throw error;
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
  cluster, authorize,
  label: "Use local Python instead of JavaScript",
  hint: "Send titles and available page details to the local Python API.",
  disclosure: "Off by default. When enabled, previews and automatic grouping send eligible tab IDs, titles, descriptions, headings and project names to your local server at 127.0.0.1:8000. Enter the code printed by your trusted server after each restart."
};
