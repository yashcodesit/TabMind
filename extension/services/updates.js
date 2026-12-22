// Public CORS endpoints only. Never forward cookies, tab data or a server-provided URL.
const options = { credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer" };

export function newer(candidate, installed) {
  if (typeof candidate !== "string" || !/^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){2,3}$/.test(candidate)) return false;
  const next = candidate.split(".").map(Number);
  if (next.some(n => n > 65535)) return false;
  const current = installed.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const diff = (next[i] || 0) - (current[i] || 0);
    if (diff) return diff > 0;
  }
  return false;
}

export async function latestRelease() {
  const response = await fetch("https://tabmind-by-yash.vercel.app/release.json",
    { ...options, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("Release unavailable");
  const { version, sha256 } = await response.json();
  if (!newer(version, "0.0.0") || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) {
    throw new Error("Invalid release");
  }
  return { version, sha256 };
}

export async function verifiedZip(release) {
  const response = await fetch("https://tabmind-by-yash.vercel.app/TabMind.zip",
    { ...options, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error("Download unavailable");
  const bytes = await response.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, "0")).join("");
  if (hex !== release.sha256) throw new Error("ZIP mismatch");
  return new Blob([bytes], { type: "application/zip" });
}
