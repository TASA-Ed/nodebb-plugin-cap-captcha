import { nconf, translator, user } from "./host.js";
import { loadSettings } from "./settings.js";
import { getResources } from "./resources.js";

export { init, addAdminNavigation } from "./admin.js";
export { verifyLogin, verifyRegister } from "./verify.js";

interface FormEntry {
  label: string;
  inputId: string;
  styleName: string;
  html: string;
}

interface BuildData {
  req: { uid: number; query: { lang?: string } };
  res: { locals: { config?: { userLang: string } } };
  templateData: {
    loginFormEntry?: FormEntry[];
    regFormEntry?: FormEntry[];
  };
}

function escapeAttribute(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[char]!
  );
}

async function addWidget(data: BuildData, page: "login" | "register"): Promise<BuildData> {
  const settings = await loadSettings();
  if (!settings[page]) return data;
  if (!settings.endpoint || !settings.secret) {
    throw new Error("[[cap-captcha:configuration-incomplete]]");
  }
  const resources = getResources(settings, String(nconf.get("relative_path") ?? ""));
  const language =
    data.req.query.lang ||
    (data.res.locals.config ?? (await user.getSettings(data.req.uid))).userLang;
  // NodeBB inserts entry HTML verbatim; only the entry label goes through tx().
  const [loadError, required, noscript] = await Promise.all(
    ["load-error", "required", "noscript"].map((key) =>
      translator.translate(`[[cap-captcha:${key}]]`, language).then(escapeAttribute)
    )
  );
  const id = `cap-captcha-${page}`;
  const key = page === "login" ? "loginFormEntry" : "regFormEntry";
  const entries = (data.templateData[key] ??= []);
  entries.push({
    label: "cap-captcha:label",
    inputId: id,
    styleName: "cap-captcha-entry",
    html: `<div class="cap-captcha" data-cap-load-error="${loadError}"
      data-cap-widget-url="${escapeAttribute(resources.widget)}"
      data-cap-wasm-url="${escapeAttribute(resources.wasm)}"
      data-cap-hashwx-url="${escapeAttribute(resources.hashwx)}"
      data-cap-pako-url="${escapeAttribute(resources.pako)}">
      <cap-widget id="${id}" required data-cap-api-endpoint="${escapeAttribute(settings.endpoint)}" data-cap-hidden-field-name="cap-token" aria-describedby="${id}-status" tabindex="-1"></cap-widget>
      <p id="${id}-status" class="cap-captcha-status text-danger small mt-2 mb-0" role="alert" hidden>${required}</p>
      <noscript><p class="text-danger">${noscript}</p></noscript>
    </div>`
  });
  return data;
}

export async function addLoginWidget(data: BuildData): Promise<BuildData> {
  return addWidget(data, "login");
}

export async function addRegisterWidget(data: BuildData): Promise<BuildData> {
  return addWidget(data, "register");
}
