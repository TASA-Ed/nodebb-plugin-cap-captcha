import assert from "node:assert/strict";
import test from "node:test";
import english from "../public/languages/en-GB/cap-captcha.json" with { type: "json" };
import chinese from "../public/languages/zh-CN/cap-captcha.json" with { type: "json" };

const catalogs: Record<string, Record<string, string>> = {
  "en-GB": english,
  "zh-CN": chinese,
  test: {
    "load-error": '" onmouseover="alert(1)" & <load>',
    required: '<img src=x onerror="alert(1)"> & wait',
    noscript: "JavaScript's <required> & unavailable"
  }
};
const hostModules: Record<string, unknown> = {
  nconf: { get: () => "" },
  "./src/meta": {
    settings: {
      get: async () => ({ login: true, register: true, endpoint: "/cap/", secret: "private-key" })
    }
  },
  "./src/routes/helpers": {},
  "./src/socket.io/admin": { plugins: {} },
  "./src/user": {
    getSettings: async (uid: number) => ({ userLang: uid === 0 ? "en-GB" : "zh-CN" })
  },
  "./src/translator": {
    async translate(text: string, language: string) {
      const key = /^\[\[cap-captcha:([^\]]+)\]\]$/.exec(text)?.[1];
      assert.ok(key && catalogs[language]?.[key], `Unknown translation: ${language} ${text}`);
      return catalogs[language][key];
    }
  }
};
Object.assign(globalThis, {
  nodebb: {
    require(id: string) {
      assert.ok(Object.hasOwn(hostModules, id), `Unexpected host module: ${id}`);
      return hostModules[id];
    }
  }
});
// Exercise NodeBB's module-loading boundary: the host adapter must exist before import.
const { addLoginWidget, addRegisterWidget } = await import("../lib/index.js");

for (const [page, addWidget] of [
  ["login", addLoginWidget],
  ["register", addRegisterWidget]
] as const) {
  test(`${page} HTML follows page language precedence before either rendering path`, async () => {
    for (const [query, config, uid, language] of [
      [{ lang: "en-GB" }, { userLang: "zh-CN" }, 1, "en-GB"],
      [{}, { userLang: "zh-CN" }, 0, "zh-CN"],
      [{}, undefined, 1, "zh-CN"],
      [{}, undefined, 0, "en-GB"]
    ] as const) {
      const data = await addWidget({
        req: { query, uid },
        res: { locals: { config } },
        templateData: {}
      });
      // Ajaxify receives JSON, while the initial render receives the same data directly.
      for (const templateData of [
        data.templateData,
        JSON.parse(JSON.stringify(data.templateData))
      ]) {
        const entry = templateData[page === "login" ? "loginFormEntry" : "regFormEntry"]![0];
        assert.ok(entry.html.includes(`data-cap-load-error="${catalogs[language]["load-error"]}"`));
        assert.ok(entry.html.includes(`hidden>${catalogs[language].required}</p>`));
        assert.ok(entry.html.includes(`>${catalogs[language].noscript}</p></noscript>`));
        assert.doesNotMatch(entry.html, /\[\[cap-captcha:/);
      }
    }
  });
}

test("translated attributes and text cannot create HTML or event handlers", async () => {
  const data = await addLoginWidget({
    req: { uid: 0, query: { lang: "test" } },
    res: { locals: {} },
    templateData: {}
  });
  const html = data.templateData.loginFormEntry![0].html;
  assert.ok(
    html.includes(
      'data-cap-load-error="&quot; onmouseover=&quot;alert(1)&quot; &amp; &lt;load&gt;"'
    )
  );
  assert.ok(html.includes("hidden>&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; wait</p>"));
  assert.ok(html.includes("JavaScript&#39;s &lt;required&gt; &amp; unavailable</p></noscript>"));
});
