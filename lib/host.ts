import type { RequestHandler, Router } from "express";

interface NodeBBHost {
  require(id: string): unknown;
}

interface Meta {
  settings: {
    get(namespace: string): Promise<Record<string, unknown> | null>;
    set(namespace: string, settings: Record<string, unknown>): Promise<void>;
  };
}

interface RouteHelpers {
  setupAdminPageRoute(
    router: Router,
    path: string,
    middleware: RequestHandler[],
    controller: RequestHandler,
  ): void;
  tryRoute(controller: RequestHandler): RequestHandler;
}

const host = (globalThis as typeof globalThis & { nodebb?: NodeBBHost }).nodebb;
if (!host) {
  throw new Error("Cap CAPTCHA requires NodeBB's nodebb.require host adapter");
}

export const nconf = host.require("nconf") as { get(key: string): unknown };
export const meta = host.require("./src/meta") as Meta;
export const socketAdmin = host.require("./src/socket.io/admin") as {
  plugins: Record<string, (socket: { uid: number }, data: unknown) => Promise<unknown>>;
};
export const routeHelpers = host.require("./src/routes/helpers") as RouteHelpers;
export const translator = host.require("./src/translator") as {
  translate(text: string, language: string): Promise<string>;
};
 export const user = host.require("./src/user") as {
   getSettings(uid: number): Promise<{ userLang: string }>;
  isAdministrator(uid: number): Promise<boolean>;
 };
