import type { Settings } from "./settings.js";
import manifest from "../package.json" with { type: "json" };

interface Resources {
  widget: string;
  wasm: string;
  hashwx: string;
  pako: string;
}

export function getResources(settings: Settings, relativePath: string): Resources {
  if (settings.assetSource === "custom") {
    return {
      widget: settings.widgetUrl,
      wasm: settings.wasmUrl,
      hashwx: settings.hashwxUrl,
      pako: settings.pakoUrl
    };
  }
  if (settings.assetSource === "jsdelivr") {
    // ESM conversion avoids Cap's anonymous AMD definition colliding with NodeBB.
    return {
      widget: `https://cdn.jsdelivr.net/npm/cap-widget@${manifest.dependencies["cap-widget"]}/+esm`,
      wasm: `https://cdn.jsdelivr.net/npm/@cap.js/wasm@${manifest.dependencies["@cap.js/wasm"]}/browser/cap_wasm_bg.wasm`,
      hashwx: `https://cdn.jsdelivr.net/npm/@cap.js/wasm@${manifest.dependencies["@cap.js/wasm"]}/browser/hashwx.wasm`,
      pako: `https://cdn.jsdelivr.net/npm/pako@${manifest.dependencies.pako}/dist/pako_inflate.min.js`
    };
  }
  const base = `${relativePath}/plugins/@tasaed/nodebb-plugin-cap-captcha/esm/`;
  return {
    widget: `${base}widget.js`,
    wasm: `${base}cap_wasm_bg.wasm`,
    hashwx: `${base}hashwx.wasm`,
    pako: `${base}pako_inflate.min.js`
  };
}
