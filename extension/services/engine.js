const endpoint = "http://127.0.0.1:8000/cluster";

export async function cluster(payload, signal) {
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
  return response.json().catch(() => null);
}
