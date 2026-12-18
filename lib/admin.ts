import type { RequestHandler, Router } from "express";
import { routeHelpers, socketAdmin, user } from "./host.js";
import { getAdminSettings, saveSettings, SettingsError } from "./settings.js";

interface InitData {
  router: Router;
  middleware: {
    admin: { checkPrivileges: RequestHandler };
    applyCSRF: RequestHandler;
  };
}

export async function init({ router, middleware }: InitData): Promise<void> {
  routeHelpers.setupAdminPageRoute(
    router,
    "/admin/plugins/cap-captcha",
    [middleware.admin.checkPrivileges],
    async (_req, res) => {
      try {
        res.render("admin/plugins/cap-captcha", {
          title: "Cap CAPTCHA",
          settings: await getAdminSettings()
        });
      } catch {
        throw new Error("[[cap-captcha:invalid-settings]]");
      }
    }
  );
  socketAdmin.plugins.saveCapCaptcha = async (socket, data) => {
    if (!socket?.uid || !(await user.isAdministrator(socket.uid))) {
      throw new Error("[[error:no-privileges]]");
    }
    try {
      return await saveSettings(data);
    } catch (error) {
      throw new Error(
        error instanceof SettingsError ? error.message : "[[cap-captcha:invalid-settings]]"
      );
    }
  };
}

export async function addAdminNavigation<
  T extends { plugins: { route: string; icon: string; name: string }[] }
>(header: T): Promise<T> {
  header.plugins.push({ route: "/plugins/cap-captcha", icon: "fa-shield", name: "Cap CAPTCHA" });
  return header;
}
