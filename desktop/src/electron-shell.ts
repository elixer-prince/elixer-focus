import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { setupDesktopAutoUpdates } from "./auto-updates.js";

export const APP_SCHEME = "app";
export const APP_HOST = "elixer-focus";
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

export type DesktopRuntime = {
  app: typeof import("electron").app;
  BrowserWindow: typeof import("electron").BrowserWindow;
  net: typeof import("electron").net;
  protocol: typeof import("electron").protocol;
  session: typeof import("electron").session;
  shell: typeof import("electron").shell;
  Menu: typeof import("electron").Menu;
  dialog: typeof import("electron").dialog;
  autoUpdater: typeof import("electron-updater").autoUpdater;
};

type DesktopOptions = {
  developmentServerUrl: string;
  rendererDirectory: string;
  appImagePath?: string;
};

export function resolveRendererFilePath(
  rendererDirectory: string,
  requestPath: string,
): string | null {
  let decodedPath: string;

  try {
    decodedPath = decodeURIComponent(requestPath);
  } catch {
    return null;
  }

  const rendererRoot = path.resolve(rendererDirectory);
  const relativePath = decodedPath.replace(/^[/\\]+/, "") || "index.html";
  const requestedPath = path.resolve(rendererRoot, relativePath);
  const pathFromRoot = path.relative(rendererRoot, requestedPath);

  if (
    pathFromRoot === ".." ||
    pathFromRoot.startsWith(`..${path.sep}`) ||
    path.isAbsolute(pathFromRoot)
  ) {
    return null;
  }

  return requestedPath;
}

function isPathInside(root: string, target: string): boolean {
  const pathFromRoot = path.relative(root, target);

  return (
    pathFromRoot === "" ||
    (pathFromRoot !== ".." &&
      !pathFromRoot.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(pathFromRoot))
  );
}

export function createAppProtocolHandler(
  rendererDirectory: string,
  fetch: typeof import("electron").net.fetch,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const requestUrl = new URL(request.url);

    if (
      requestUrl.protocol !== `${APP_SCHEME}:` ||
      requestUrl.host !== APP_HOST ||
      requestUrl.username !== "" ||
      requestUrl.password !== ""
    ) {
      return new Response("Not found", { status: 404 });
    }

    const requestedPath = resolveRendererFilePath(
      rendererDirectory,
      requestUrl.pathname,
    );

    if (requestedPath === null) {
      return new Response("Forbidden", { status: 403 });
    }

    const rendererRoot = await realpath(rendererDirectory);
    let filePath: string | null = null;

    try {
      const resolvedPath = await realpath(requestedPath);

      if (isPathInside(rendererRoot, resolvedPath)) {
        const fileInfo = await stat(resolvedPath);

        if (fileInfo.isFile()) {
          filePath = resolvedPath;
        }
      }
    } catch {
      filePath = null;
    }

    if (filePath === null) {
      if (
        !request.headers.get("accept")?.includes("text/html") ||
        path.extname(requestedPath) !== ""
      ) {
        return new Response("Not found", { status: 404 });
      }

      filePath = path.join(rendererRoot, "index.html");
    }

    try {
      const resolvedFilePath = await realpath(filePath);

      if (!isPathInside(rendererRoot, resolvedFilePath)) {
        return new Response("Forbidden", { status: 403 });
      }

      const fileInfo = await stat(resolvedFilePath);

      if (!fileInfo.isFile()) {
        return new Response("Not found", { status: 404 });
      }

      return fetch(pathToFileURL(resolvedFilePath).href);
    } catch {
      return new Response("Not found", { status: 404 });
    }
  };
}

function isWebUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url);

    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
  } catch {
    return false;
  }
}

function openExternalUrl(shell: DesktopRuntime["shell"], url: string): void {
  if (isWebUrl(url)) {
    void shell.openExternal(url).catch(() => undefined);
  }
}

function addYoutubeReferrerHeader(session: DesktopRuntime["session"]): void {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: ["*://*.youtube.com/*", "*://*.youtube-nocookie.com/*"],
    },
    (details, callback) => {
      callback({
        requestHeaders: {
          ...details.requestHeaders,
          Referer: "https://elixerfocus.com/",
        },
      });
    },
  );
}

function isTrustedNavigation(
  url: string,
  isPackaged: boolean,
  developmentServerUrl: string,
): boolean {
  try {
    const parsedUrl = new URL(url);

    if (isPackaged && parsedUrl.protocol === `${APP_SCHEME}:`) {
      return (
        parsedUrl.host === APP_HOST &&
        parsedUrl.username === "" &&
        parsedUrl.password === ""
      );
    }

    if (isPackaged) {
      return false;
    }

    return (
      parsedUrl.origin === new URL(developmentServerUrl).origin &&
      parsedUrl.username === "" &&
      parsedUrl.password === ""
    );
  } catch {
    return false;
  }
}

export function startDesktopApp(
  runtime: DesktopRuntime,
  options: DesktopOptions,
): Promise<void> {
  runtime.protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ]);

  runtime.app.on("window-all-closed", () => {
    runtime.app.quit();
  });

  return runtime.app.whenReady().then(async () => {
    addYoutubeReferrerHeader(runtime.session);

    if (runtime.app.isPackaged) {
      runtime.protocol.handle(
        APP_SCHEME,
        createAppProtocolHandler(options.rendererDirectory, runtime.net.fetch),
      );
    }

    const window = new runtime.BrowserWindow({
      width: 1280,
      height: 900,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
      },
    });

    window.webContents.on("will-navigate", (event, url) => {
      if (
        isTrustedNavigation(
          url,
          runtime.app.isPackaged,
          options.developmentServerUrl,
        )
      ) {
        return;
      }

      event.preventDefault();
      openExternalUrl(runtime.shell, url);
    });

    window.webContents.setWindowOpenHandler(({ url }) => {
      openExternalUrl(runtime.shell, url);
      return { action: "deny" };
    });

    await window.loadURL(
      runtime.app.isPackaged ? `${APP_ORIGIN}/` : options.developmentServerUrl,
    );

    setupDesktopAutoUpdates({
      app: runtime.app,
      Menu: runtime.Menu,
      dialog: runtime.dialog,
      shell: runtime.shell,
      updater: runtime.autoUpdater,
      appImagePath: options.appImagePath,
    });
  });
}
