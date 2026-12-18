import type { CapWidget } from "cap-widget";

const boundForms = new WeakSet<HTMLFormElement>();
let widgetModule: Promise<unknown> | undefined;

export async function mount(): Promise<void> {
  for (const container of document.querySelectorAll<HTMLElement>(".cap-captcha")) {
    const widget = container.querySelector<CapWidget>("cap-widget");
    const status = container.querySelector<HTMLElement>(".cap-captcha-status");
    const form = widget?.closest("form");
    if (!widget || !status || !form || boundForms.has(form)) continue;
    boundForms.add(form);
    const requiredMessage = status.textContent;
    const language = document.documentElement.lang.toLowerCase();
    if (language) widget.setAttribute("data-cap-lang", language);

    const showRequired = () => {
      status.textContent = requiredMessage;
      status.hidden = false;
      widget.setAttribute("aria-invalid", "true");
      widget.focus();
    };
    const clearError = () => {
      status.hidden = true;
      widget.removeAttribute("aria-invalid");
    };
    const guard = (event: Event) => {
      if (widget.token) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      showRequired();
    };

    // NodeBB's click handlers use ajaxSubmit, bypassing native required validation.
    form.addEventListener(
      "click",
      (event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('button[type="submit"], input[type="submit"]')
        ) {
          guard(event);
        }
      },
      true
    );
    form.addEventListener("submit", guard, true);
    widget.addEventListener("invalid", () => {
      showRequired();
    });
    widget.addEventListener("solve", clearError);
    widget.addEventListener("reset", clearError);
    form.addEventListener("reset", () => {
      widget.reset();
    });

    // AJAX errors can consume a one-use token. Keep it through serialization, then reset.
    $(form).on("form-submit-notify.capCaptcha", () => {
      const xhr = $(form).data("jqxhr") as JQuery.jqXHR | undefined;
      xhr?.always(() => {
        if (widget.isConnected) widget.reset();
      });
    });
  }
  if (!widgetModule) {
    const container = document.querySelector<HTMLElement>(".cap-captcha");
    if (!container) return;
    const { capWidgetUrl, capWasmUrl, capHashwxUrl, capPakoUrl } = container.dataset;
    if (!capWidgetUrl || !capWasmUrl || !capHashwxUrl || !capPakoUrl) {
      throw new Error("Cap resource URLs are missing");
    }
    // Cap reads these at module evaluation / first solve, before any widget upgrades.
    window.CAP_CUSTOM_WASM_URL = new URL(capWasmUrl, location.href).href;
    window.CAP_CUSTOM_HASHWX_URL = new URL(capHashwxUrl, location.href).href;
    window.CAP_PAKO_URL = new URL(capPakoUrl, location.href).href;
    widgetModule = import(new URL(capWidgetUrl, location.href).href);
  }
  await widgetModule;
  if (!customElements.get("cap-widget")) {
    throw new Error("The configured module did not register cap-widget");
  }
}
