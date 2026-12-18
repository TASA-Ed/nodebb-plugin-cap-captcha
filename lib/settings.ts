import { meta } from "./host.js";

export interface Settings {
  login: boolean;
  register: boolean;
  endpoint: string;
  secret: string;
  assetSource: "local" | "jsdelivr" | "custom";
  widgetUrl: string;
  wasmUrl: string;
  hashwxUrl: string;
  pakoUrl: string;
}

export type AdminSettings = Omit<Settings, "secret"> & { secretConfigured: boolean };

export class SettingsError extends Error {
  constructor(key: string) {
    super(`[[cap-captcha:${key}]]`);
  }
}

const resourceFields = ["widgetUrl", "wasmUrl", "hashwxUrl", "pakoUrl"] as const;
const disabledValues = new Set<unknown>([undefined, null, false, 0, "", "0", "false"]);

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readSwitch(value: unknown): boolean {
  // NodeBB database backends may return stringified scalar values. Unknown
  // persisted values must not silently turn off an already configured guard.
  return !disabledValues.has(value);
}

function normalizeUrl(value: string, endpoint: boolean): string {
  const input = value.trim();
  const error = endpoint ? "invalid-endpoint" : "invalid-resource-url";
  if (!input) {
    return "";
  }
  const relative = input.startsWith("/") && !input.startsWith("//");
  if ((!relative && !/^https?:\/\/[^/]/i.test(input)) || /[\\\s\p{Cc}]/u.test(input)) {
    throw new SettingsError(error);
  }
  let url: URL;
  try {
    url = new URL(input, "https://nodebb.invalid");
  } catch {
    throw new SettingsError(error);
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (relative && url.pathname.startsWith("//")) ||
    (endpoint && (input.includes("?") || input.includes("#")))
  ) {
    throw new SettingsError(error);
  }
  if (endpoint) {
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/`;
  }
  return relative ? `${url.pathname}${url.search}${url.hash}` : url.href;
}

export function normalizeEndpoint(value: string): string {
  return normalizeUrl(value, true);
}

export async function loadSettings(): Promise<Settings> {
  const stored = (await meta.settings.get("cap-captcha")) ?? {};
  return {
    login: readSwitch(stored.login),
    register: readSwitch(stored.register),
    endpoint: readString(stored.endpoint),
    secret: readString(stored.secret),
    assetSource:
      stored.assetSource === "jsdelivr" || stored.assetSource === "custom"
        ? stored.assetSource
        : "local",
    widgetUrl: readString(stored.widgetUrl),
    wasmUrl: readString(stored.wasmUrl),
    hashwxUrl: readString(stored.hashwxUrl),
    pakoUrl: readString(stored.pakoUrl)
  };
}

function publicSettings(settings: Settings): AdminSettings {
  const { secret, ...publicValues } = settings;
  return { ...publicValues, secretConfigured: Boolean(secret.trim()) };
}

export async function getAdminSettings(): Promise<AdminSettings> {
  return publicSettings(await loadSettings());
}

export async function saveSettings(input: unknown): Promise<AdminSettings> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new SettingsError("invalid-settings");
  }
  const values = input as Record<string, unknown>;
  if (
    typeof values.login !== "boolean" ||
    typeof values.register !== "boolean" ||
    typeof values.endpoint !== "string" ||
    !["local", "jsdelivr", "custom"].includes(values.assetSource as string) ||
    resourceFields.some((field) => typeof values[field] !== "string") ||
    (values.secret !== undefined && typeof values.secret !== "string") ||
    (values.clearSecret !== undefined && typeof values.clearSecret !== "boolean")
  ) {
    throw new SettingsError("invalid-settings");
  }

  const existing = await loadSettings();
  const replacementSecret = readString(values.secret).trim();
  if (values.clearSecret === true && replacementSecret) {
    throw new SettingsError("invalid-settings");
  }
  const settings: Settings = {
    login: values.login,
    register: values.register,
    endpoint: normalizeEndpoint(values.endpoint),
    secret: values.clearSecret === true ? "" : replacementSecret || existing.secret,
    assetSource: values.assetSource as Settings["assetSource"],
    widgetUrl: normalizeUrl(values.widgetUrl as string, false),
    wasmUrl: normalizeUrl(values.wasmUrl as string, false),
    hashwxUrl: normalizeUrl(values.hashwxUrl as string, false),
    pakoUrl: normalizeUrl(values.pakoUrl as string, false)
  };
  if (settings.assetSource === "custom" && resourceFields.some((field) => !settings[field])) {
    throw new SettingsError("invalid-resource-url");
  }
  if (settings.login || settings.register) {
    if (!settings.endpoint) {
      throw new SettingsError("invalid-endpoint");
    }
    if (!settings.secret.trim()) {
      throw new SettingsError("secret-required");
    }
  }
  // Bypass admin.settings.set: that socket API logs raw settings to events.
  await meta.settings.set("cap-captcha", { ...settings });
  return publicSettings(settings);
}
