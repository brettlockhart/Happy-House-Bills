export function isDevBypassEnabled(): boolean {
  if (process.env.HHB_DEV_BYPASS !== "1") return false;
  if (process.env.HHB_DEV_BYPASS_ALLOW_CLOUD === "1") return true;
  const cloudUrl = process.env.CONVEX_CLOUD_URL?.trim() ?? "";
  if (!cloudUrl) return false;
  try {
    const parsed = new URL(cloudUrl);
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  } catch {
    return false;
  }
}
