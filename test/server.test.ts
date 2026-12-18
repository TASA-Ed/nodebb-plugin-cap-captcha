import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import type { Request, RequestHandler, Response as ExpressResponse, Router } from "express";

// Install the only host adapter before importing plugin modules. No NodeBB
// modules (and therefore no real NodeBB database) are loaded by this suite.
let stored: Record<string, unknown> = {};
let saves = 0;
let storageError: Error | undefined;
let forumUrl = "https://forum.example/community";
const routes = new Map<string, RequestHandler[]>();
const socketPlugins: Record<string, (socket: { uid: number }, data: unknown) => Promise<unknown>> =
  {};
let adminUids = new Set<number>([1]);
const hostModules: Record<string, unknown> = {
  nconf: { get: (key: string) => (key === "url" ? forumUrl : undefined) },
  "./src/translator": {},
  "./src/user": {
    async isAdministrator(uid: number) {
      return adminUids.has(uid);
    }
  },
  "./src/socket.io/admin": { plugins: socketPlugins },
  "./src/meta": {
    settings: {
      async get(namespace: string) {
        assert.equal(namespace, "cap-captcha");
        if (storageError) throw storageError;
        return { ...stored };
      },
      async set(namespace: string, settings: Record<string, unknown>) {
        assert.equal(namespace, "cap-captcha");
        if (storageError) throw storageError;
        stored = { ...settings };
        saves += 1;
      }
    }
  },
  "./src/routes/helpers": {
    setupAdminPageRoute(
      _router: Router,
      path: string,
      middleware: RequestHandler[],
      controller: RequestHandler
    ) {
      routes.set(`GET ${path}`, [...middleware, controller]);
      routes.set(`GET /api${path}`, [...middleware, controller]);
    },
    tryRoute(controller: RequestHandler) {
      return async (req: Request, res: ExpressResponse, next: (error?: unknown) => void) => {
        try {
          await controller(req, res, next);
        } catch (error) {
          next(error);
        }
      };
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

// These imports intentionally exercise the NodeBB module-loading boundary;
// static imports would execute before the isolated global adapter exists.
const { loadSettings, getAdminSettings, saveSettings } = await import("../lib/settings.js");
const { verifyLogin, verifyRegister } = await import("../lib/verify.js");
const { init } = await import("../lib/admin.js");

function settingsInput(overrides: Record<string, unknown> = {}) {
  return {
    login: false,
    register: false,
    endpoint: "",
    secret: "",
    assetSource: "local",
    widgetUrl: "",
    wasmUrl: "",
    hashwxUrl: "",
    pakoUrl: "",
    ...overrides
  };
}

async function dispatch(route: string, body?: unknown, admin = true, csrf = true) {
  const handlers = routes.get(route);
  assert.ok(handlers, `Missing route: ${route}`);
  let status = 200;
  let result: unknown;
  let template: string | undefined;
  // Minimal Express boundary: run the registered pipeline and observe its
  // response, rather than asserting that middleware was merely registered.
  const req = { body, headers: { admin, csrf } } as unknown as Request;
  const res = {
    status(code: number) {
      status = code;
      return res;
    },
    json(value: unknown) {
      result = value;
      return res;
    },
    render(name: string, value: unknown) {
      template = name;
      result = value;
      return res;
    }
  } as unknown as ExpressResponse;
  for (const handler of handlers) {
    let proceed = false;
    let failure: unknown;
    await handler(req, res, (error?: unknown) => {
      proceed = true;
      failure = error;
    });
    if (failure) throw failure;
    if (!proceed) break;
  }
  return { status, result, template };
}

test("persisted settings, verification, and protected ACP", async (t) => {
  await t.test("defaults are disabled and public settings never contain a secret", async () => {
    stored = settingsInput({ secret: "private-key", login: "0", register: "false" });
    assert.equal((await loadSettings()).login, false);
    assert.equal((await loadSettings()).register, false);
    const publicValues = await getAdminSettings();
    assert.equal(publicValues.secretConfigured, true);
    assert.equal(Object.hasOwn(publicValues, "secret"), false);
    assert.equal(JSON.stringify(publicValues).includes("private-key"), false);
  });

  await t.test("saving retains, replaces, and explicitly clears secrets", async () => {
    stored = settingsInput({ secret: "old-secret" });
    const saved = await saveSettings(
      settingsInput({ login: true, endpoint: "https://cap.example/site///" })
    );
    assert.equal(stored.secret, "old-secret");
    assert.equal(saved.endpoint, "https://cap.example/site/");
    assert.equal(Object.hasOwn(saved, "secret"), false);
    await assert.rejects(
      saveSettings(settingsInput({ login: true, endpoint: "/cap", clearSecret: true })),
      { message: "[[cap-captcha:secret-required]]" }
    );
    assert.equal(stored.secret, "old-secret");
    await saveSettings(settingsInput({ secret: "new-secret" }));
    assert.equal(stored.secret, "new-secret");
    await saveSettings(settingsInput({ clearSecret: true }));
    assert.equal(stored.secret, "");
    assert.equal((await getAdminSettings()).secretConfigured, false);
    const before = saves;
    await assert.rejects(saveSettings(settingsInput({ register: true, endpoint: "/cap/" })), {
      message: "[[cap-captcha:secret-required]]"
    });
    await assert.rejects(saveSettings(settingsInput({ secret: "new", clearSecret: true })), {
      message: "[[cap-captcha:invalid-settings]]"
    });
    assert.equal(saves, before);
  });

  await t.test("invalid settings never mutate storage", async () => {
    stored = settingsInput({ secret: "retain-me" });
    const before = saves;
    const endpoints = [
      "//evil.example/cap",
      "/\\evil.example/cap",
      "/a/..//evil.example",
      "https://u:p@cap.example/",
      "ftp://cap.example/",
      "cap/site",
      "https:///evil.example",
      "/cap?",
      "/cap#",
      "https://cap.example/a\nb"
    ];
    for (const endpoint of endpoints) {
      await assert.rejects(saveSettings(settingsInput({ endpoint })), {
        message: "[[cap-captcha:invalid-endpoint]]"
      });
    }
    for (const invalid of [
      null,
      [],
      {},
      settingsInput({ login: "true" }),
      settingsInput({ clearSecret: "false" }),
      settingsInput({ assetSource: "unknown" })
    ]) {
      await assert.rejects(saveSettings(invalid), { message: "[[cap-captcha:invalid-settings]]" });
    }
    await assert.rejects(saveSettings(settingsInput({ login: true })), {
      message: "[[cap-captcha:invalid-endpoint]]"
    });
    await assert.rejects(saveSettings(settingsInput({ assetSource: "custom" })), {
      message: "[[cap-captcha:invalid-resource-url]]"
    });
    for (const widgetUrl of [
      "//cdn.example/widget.js",
      "javascript:alert(1)",
      "https://user:password@cdn.example/widget.js"
    ]) {
      await assert.rejects(saveSettings(settingsInput({ widgetUrl })), {
        message: "[[cap-captcha:invalid-resource-url]]"
      });
    }
    assert.equal(saves, before);
    assert.equal(stored.secret, "retain-me");
    const accepted = await saveSettings(
      settingsInput({
        endpoint: "/cap/site",
        assetSource: "custom",
        widgetUrl: "https://cdn.jsdelivr.net/npm/cap-widget@0.1.65/+esm",
        wasmUrl: "/assets/cap.js",
        hashwxUrl: "https://cdn.example/hash.js?v=1",
        pakoUrl: "/assets/pako.js"
      })
    );
    assert.equal(accepted.endpoint, "/cap/site/");
    assert.equal(accepted.widgetUrl.endsWith("/+esm"), true);
  });

  const requests: {
    path: string;
    method: string | undefined;
    contentType: string | undefined;
    body: unknown;
  }[] = [];
  const consumed = new Set<string>();
  let responseBody: unknown = { success: true };
  let mode: "normal" | "single-use" | "redirect" | "malformed" | "http-error" = "normal";
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += String(chunk);
    const body: unknown = raw ? JSON.parse(raw) : null;
    requests.push({
      path: req.url ?? "",
      method: req.method,
      contentType: req.headers["content-type"],
      body
    });
    if (mode === "redirect") {
      res.writeHead(307, { Location: "/leaked" });
      res.end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    if (mode === "http-error") res.statusCode = 503;
    if (mode === "malformed") {
      res.end("not json: private-key");
      return;
    }
    if (mode === "single-use") {
      assert.ok(
        body && typeof body === "object" && "response" in body && typeof body.response === "string"
      );
      const success = !consumed.has(body.response);
      consumed.add(body.response);
      if (!success) res.statusCode = 400;
      res.end(JSON.stringify({ success }));
      return;
    }
    res.end(JSON.stringify(responseBody));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  });
  const address = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${address.port}`;
  const configured = {
    login: true,
    register: true,
    endpoint: `${origin}/site/`,
    secret: "private-key"
  };

  await t.test(
    "disabled guards do not fetch and enabled incomplete guards fail closed",
    async () => {
      stored = settingsInput();
      const before = requests.length;
      const data = { userData: { username: "alice" } };
      assert.equal(await verifyLogin(data), data);
      assert.equal(await verifyRegister(data), data);
      for (const config of [
        { login: true },
        { login: true, endpoint: origin },
        { ...configured, endpoint: "//evil.example" }
      ]) {
        stored = settingsInput(config);
        await assert.rejects(verifyLogin(data), {
          message: "[[cap-captcha:configuration-incomplete]]"
        });
      }
      stored = settingsInput(configured);
      for (const token of [undefined, "", "  ", 1, ["token"], { token: "x" }]) {
        await assert.rejects(verifyLogin({ userData: { "cap-token": token } }), {
          message: "[[cap-captcha:required]]"
        });
      }
      assert.equal(requests.length, before);
      stored = settingsInput({ ...configured, login: false });
      assert.equal(await verifyLogin(data), data);
      await assert.rejects(verifyRegister(data), { message: "[[cap-captcha:required]]" });
    }
  );

  await t.test("both hooks POST the protocol once and strip successful tokens", async () => {
    stored = settingsInput(configured);
    for (const verify of [verifyLogin, verifyRegister]) {
      const before = requests.length;
      const data = {
        userData: { username: "alice", "cap-token": "valid-token" },
        other: "preserved"
      };
      assert.equal(await verify(data), data);
      assert.deepEqual(data, { userData: { username: "alice" }, other: "preserved" });
      assert.equal(requests.length, before + 1);
      assert.deepEqual(requests.at(-1), {
        path: "/site/siteverify",
        method: "POST",
        contentType: "application/json",
        body: { secret: "private-key", response: "valid-token" }
      });
    }
  });

  await t.test(
    "root-relative endpoint uses configured origin, not forum subpath or request host",
    async () => {
      stored = settingsInput({ ...configured, endpoint: "/cap/site" });
      forumUrl = `${origin}/community`;
      await verifyLogin({
        userData: { "cap-token": "relative-token" },
        req: { headers: { host: "attacker.example" } }
      });
      assert.equal(requests.at(-1)?.path, "/cap/site/siteverify");
      forumUrl = "not a URL";
      await assert.rejects(verifyLogin({ userData: { "cap-token": "x" } }), {
        message: "[[cap-captcha:configuration-incomplete]]"
      });
    }
  );

  await t.test("only literal success true passes; errors never expose upstream data", async () => {
    stored = settingsInput(configured);
    for (responseBody of [
      { success: false },
      { success: "true" },
      { success: 1 },
      {},
      null,
      true,
      [{ success: true }]
    ]) {
      const data = { userData: { "cap-token": "rejected-token" } };
      await assert.rejects(verifyRegister(data), {
        message: "[[cap-captcha:verification-failed]]"
      });
      assert.equal(data.userData["cap-token"], "rejected-token");
    }
    responseBody = { success: true, error: "private-key" };
    for (mode of ["http-error", "malformed", "redirect"] as const) {
      const before = requests.length;
      await assert.rejects(verifyLogin({ userData: { "cap-token": "secret-token" } }), {
        message: "[[cap-captcha:verification-unavailable]]"
      });
      assert.equal(requests.length, before + 1, "no retries and no redirected request");
    }
    assert.equal(
      requests.some((request) => request.path === "/leaked"),
      false
    );
    mode = "normal";
  });

  await t.test("consumed tokens are never accepted from a local success cache", async () => {
    stored = settingsInput(configured);
    mode = "single-use";
    await verifyLogin({ userData: { "cap-token": "one-use-token" } });
    await assert.rejects(verifyRegister({ userData: { "cap-token": "one-use-token" } }), {
      message: "[[cap-captcha:verification-failed]]"
    });
    mode = "normal";
  });

  await t.test(
    "network failures and the five-second timeout fail safely without retry",
    async (subtest) => {
      stored = settingsInput(configured);
      let calls = 0;
      const fetchMock = subtest.mock.method(globalThis, "fetch", async () => {
        calls += 1;
        throw new Error("private-key secret-token network detail");
      });
      await assert.rejects(verifyLogin({ userData: { "cap-token": "secret-token" } }), {
        message: "[[cap-captcha:verification-unavailable]]"
      });
      assert.equal(calls, 1);
      const realTimeout = AbortSignal.timeout.bind(AbortSignal);
      subtest.mock.method(AbortSignal, "timeout", (milliseconds: number) => {
        assert.equal(milliseconds, 5000);
        return realTimeout(1);
      });
      fetchMock.mock.mockImplementation(async (_url: unknown, options?: RequestInit) => {
        calls += 1;
        assert.equal(options?.redirect, "error");
        assert.ok(options?.signal);
        await once(options.signal, "abort");
        throw options.signal.reason;
      });
      await assert.rejects(verifyLogin({ userData: { "cap-token": "secret-token" } }), {
        message: "[[cap-captcha:verification-unavailable]]"
      });
      assert.equal(calls, 2);
    }
  );

  await t.test("ACP page, API page, and socket save deny unauthorized access", async () => {
    const router = {} as unknown as Router;
    await init({
      router,
      middleware: {
        admin: {
          checkPrivileges(req, res, next) {
            if (!req.headers.admin) {
              res.status(403).json({ error: "denied" });
              return;
            }
            next();
          }
        },
        applyCSRF(req, res, next) {
          if (!req.headers.csrf) {
            res.status(403).json({ error: "csrf" });
            return;
          }
          next();
        }
      }
    });
    stored = settingsInput({ secret: "private-key" });
    const before = saves;
    for (const route of ["GET /admin/plugins/cap-captcha", "GET /api/admin/plugins/cap-captcha"]) {
      assert.equal((await dispatch(route, settingsInput(), false)).status, 403);
    }
    await assert.rejects(socketPlugins.saveCapCaptcha({ uid: 0 }, settingsInput()), {
      message: "[[error:no-privileges]]"
    });
    await assert.rejects(socketPlugins.saveCapCaptcha({ uid: 2 }, settingsInput()), {
      message: "[[error:no-privileges]]"
    });
    assert.equal(saves, before);
    const page = await dispatch("GET /admin/plugins/cap-captcha");
    assert.equal(page.template, "admin/plugins/cap-captcha");
    assert.equal(JSON.stringify(page.result).includes("private-key"), false);
    const saved = await socketPlugins.saveCapCaptcha({ uid: 1 }, settingsInput());
    assert.equal(JSON.stringify(saved).includes("private-key"), false);
    assert.equal(stored.secret, "private-key");
    await assert.rejects(socketPlugins.saveCapCaptcha({ uid: 1 }, {}), {
      message: "[[cap-captcha:invalid-settings]]"
    });
    storageError = new Error("database private-key internal detail");
    await assert.rejects(socketPlugins.saveCapCaptcha({ uid: 1 }, settingsInput()), {
      message: "[[cap-captcha:invalid-settings]]"
    });
    await assert.rejects(dispatch("GET /admin/plugins/cap-captcha"), {
      message: "[[cap-captcha:invalid-settings]]"
    });
    await assert.rejects(verifyLogin({ userData: { "cap-token": "x" } }), {
      message: "[[cap-captcha:verification-unavailable]]"
    });
    storageError = undefined;
  });
});
