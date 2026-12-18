import { nconf } from "./host.js";
import { loadSettings, normalizeEndpoint } from "./settings.js";

async function verify<T extends { userData: Record<string, unknown> }>(
  data: T,
  action: "login" | "register"
): Promise<T> {
  let settings;
  try {
    settings = await loadSettings();
  } catch {
    throw new Error("[[cap-captcha:verification-unavailable]]");
  }
  if (!settings[action]) {
    return data;
  }

  let endpoint: string;
  try {
    const normalized = normalizeEndpoint(settings.endpoint);
    if (!normalized || !settings.secret.trim()) {
      throw new Error("Missing configuration");
    }
    if (normalized.startsWith("/")) {
      const forumUrl = nconf.get("url");
      if (typeof forumUrl !== "string") {
        throw new Error("Missing forum URL");
      }
      const origin = new URL(forumUrl);
      if (!["http:", "https:"].includes(origin.protocol)) {
        throw new Error("Invalid forum URL");
      }
      endpoint = new URL(`${normalized}siteverify`, origin.origin).href;
    } else {
      endpoint = `${normalized}siteverify`;
    }
  } catch {
    throw new Error("[[cap-captcha:configuration-incomplete]]");
  }

  const token = data.userData?.["cap-token"];
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("[[cap-captcha:required]]");
  }

  let result: unknown;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: settings.secret, response: token }),
      signal: AbortSignal.timeout(5000),
      redirect: "error"
    });
    if (response.status >= 400 && response.status < 500) {
      // capd returns 4xx for expired, invalid, or already consumed tokens.
      await response.body?.cancel();
    } else {
      if (!response.ok) throw new Error("Upstream verification unavailable");
      result = await response.json();
    }
  } catch {
    // Neither upstream bodies nor thrown errors are safe to show or log.
    throw new Error("[[cap-captcha:verification-unavailable]]");
  }
  if (!result || typeof result !== "object" || !("success" in result) || result.success !== true) {
    throw new Error("[[cap-captcha:verification-failed]]");
  }
  // Never persist a consumed token in account/session data. Each attempt goes
  // upstream exactly once; Cap, not a local success cache, enforces single use.
  delete data.userData["cap-token"];
  return data;
}

export async function verifyLogin<T extends { userData: Record<string, unknown> }>(
  data: T
): Promise<T> {
  return verify(data, "login");
}

export async function verifyRegister<T extends { userData: Record<string, unknown> }>(
  data: T
): Promise<T> {
  return verify(data, "register");
}
