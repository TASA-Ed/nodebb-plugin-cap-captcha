import type * as Client from "./client";

declare const config: { relative_path: string };
declare function require(
  modules: string[],
  callback: (hooks: { on(name: string, callback: () => void): void }) => void
): void;

$(() => {
  const moduleUrl = `${config.relative_path}/plugins/@tasaed/nodebb-plugin-cap-captcha/esm/client.js`;
  let client: Promise<typeof Client> | undefined;
  const mount = async () => {
    if (!document.querySelector(".cap-captcha")) return;
    try {
      client ??= import(/* webpackIgnore: true */ moduleUrl);
      await (await client).mount();
    } catch (error) {
      for (const container of document.querySelectorAll<HTMLElement>(".cap-captcha")) {
        const status = container.querySelector<HTMLElement>(".cap-captcha-status");
        if (status) {
          status.textContent = container.dataset.capLoadError ?? "";
          status.hidden = false;
        }
      }
      console.error("[cap-captcha] Widget could not load", error);
    }
  };
  require(["hooks"], (hooks) => {
    hooks.on("action:ajaxify.end", () => {
      void mount();
    });
    void mount();
  });
});
