import * as alerts from "alerts";
import { translate } from "translator";

type AssetSource = "local" | "jsdelivr" | "custom";
interface AdminSettings {
  login: boolean;
  register: boolean;
  endpoint: string;
  secretConfigured: boolean;
  assetSource: AssetSource;
  widgetUrl: string;
  wasmUrl: string;
  hashwxUrl: string;
  pakoUrl: string;
}

const boundForms = new WeakSet<HTMLFormElement>();
const resourceFields = ["widgetUrl", "wasmUrl", "hashwxUrl", "pakoUrl"] as const;
const saveErrors: Record<string, true> = {
  "[[cap-captcha:invalid-settings]]": true,
  "[[cap-captcha:invalid-endpoint]]": true,
  "[[cap-captcha:invalid-resource-url]]": true,
  "[[cap-captcha:secret-required]]": true,
  "[[cap-captcha:configuration-incomplete]]": true
};

function isAdminSettings(value: unknown): value is AdminSettings {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.login === "boolean" &&
    typeof data.register === "boolean" &&
    typeof data.endpoint === "string" &&
    typeof data.secretConfigured === "boolean" &&
    (data.assetSource === "local" ||
      data.assetSource === "jsdelivr" ||
      data.assetSource === "custom") &&
    resourceFields.every((field) => typeof data[field] === "string")
  );
}

export function init(): void {
  const settingsForm = document.querySelector<HTMLFormElement>("#cap-captcha-settings");
  if (!settingsForm || boundForms.has(settingsForm)) return;
  const form = settingsForm;
  boundForms.add(form);

  const input = (name: string): HTMLInputElement =>
    form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  const save = document.querySelector<HTMLButtonElement>('button[form="cap-captcha-settings"]')!;
  const custom = form.querySelector<HTMLFieldSetElement>("#cap-custom-resources")!;
  const fieldsets = form.querySelectorAll<HTMLFieldSetElement>("fieldset");
  const status = form.querySelector<HTMLElement>("#cap-save-status")!;
  const error = form.querySelector<HTMLElement>("#cap-save-error")!;
  const configured = form.querySelector<HTMLElement>("#cap-secret-configured")!;
  const unconfigured = form.querySelector<HTMLElement>("#cap-secret-unconfigured")!;
  const pendingMessage = status.dataset.pending!;
  const savedMessage = status.dataset.saved!;
  const fallbackError = error.textContent!;
  let saving = false;

  const updateCustom = () => {
    const active =
      form.querySelector<HTMLInputElement>('input[name="assetSource"]:checked')!.value === "custom";
    custom.hidden = !active;
    custom.disabled = saving || !active;
  };
  const clearError = () => {
    error.hidden = true;
    for (const control of form.querySelectorAll<HTMLInputElement>('[aria-invalid="true"]')) {
      control.removeAttribute("aria-invalid");
      control.setCustomValidity("");
    }
  };

  form.addEventListener("change", () => {
    updateCustom();
    clearError();
    status.textContent = "";
  });
  form.addEventListener("input", clearError);
  updateCustom();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (saving) return;
    void submit();
  });

  async function submit(): Promise<void> {
    clearError();
    const payload = {
      login: input("login").checked,
      register: input("register").checked,
      endpoint: input("endpoint").value,
      secret: input("secret").value,
      clearSecret: input("clearSecret").checked,
      assetSource: form.querySelector<HTMLInputElement>('input[name="assetSource"]:checked')!
        .value as AssetSource,
      widgetUrl: input("widgetUrl").value,
      wasmUrl: input("wasmUrl").value,
      hashwxUrl: input("hashwxUrl").value,
      pakoUrl: input("pakoUrl").value
    };
    saving = true;
    save.disabled = true;
    form.setAttribute("aria-busy", "true");
    fieldsets.forEach((fieldset) => {
      fieldset.disabled = true;
    });
    status.textContent = pendingMessage;
    let failed = false;

    try {
      const data = await new Promise<unknown>((resolve, reject) => {
        socket.emit("admin.plugins.saveCapCaptcha", payload, (err, result) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
      if (!isAdminSettings(data)) throw new Error("Invalid settings response");
      input("login").checked = data.login;
      input("register").checked = data.register;
      input("endpoint").value = data.endpoint;
      for (const field of resourceFields) input(field).value = data[field];
      form.querySelector<HTMLInputElement>(
        `input[name="assetSource"][value="${data.assetSource}"]`
      )!.checked = true;
      input("secret").value = "";
      input("clearSecret").checked = false;
      configured.hidden = !data.secretConfigured;
      unconfigured.hidden = data.secretConfigured;
      status.textContent = savedMessage;
      alerts.success(savedMessage);
    } catch (err) {
      let message = fallbackError;
      const errMsg =
        err && typeof err === "object" && "message" in err && typeof err.message === "string"
          ? err.message
          : undefined;
      if (errMsg && Object.hasOwn(saveErrors, errMsg)) {
        message = await translate(errMsg);
        const invalidField =
          errMsg === "[[cap-captcha:invalid-endpoint]]"
            ? "endpoint"
            : errMsg === "[[cap-captcha:secret-required]]"
              ? "secret"
              : undefined;
        if (invalidField) {
          input(invalidField).setAttribute("aria-invalid", "true");
          input(invalidField).setCustomValidity(message);
        }
      }
      error.textContent = message;
      alerts.error(message);
      failed = true;
    } finally {
      saving = false;
      save.disabled = false;
      form.removeAttribute("aria-busy");
      fieldsets.forEach((fieldset) => {
        fieldset.disabled = false;
      });
      updateCustom();
      if (failed) {
        status.textContent = "";
        error.hidden = false;
        error.focus();
      }
    }
  }
}
