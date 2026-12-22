import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";

import {
  APP_ORIGIN,
  APP_SCHEME,
  createAppProtocolHandler,
  resolveRendererFilePath,
  startDesktopApp,
} from "./electron-shell.js";
import type { DesktopRuntime } from "./electron-shell.js";

const DEVELOPMENT_SERVER_URL = "http://127.0.0.1:5173";
const RENDERER_FIXTURE_DIRECTORY = fileURLToPath(
  new URL("../test/fixtures/renderer/", import.meta.url),
);

function createRuntime(isPackaged = false) {
  const startupOrder: string[] = [];
  const webContents = {
    on: vi.fn(),
    setWindowOpenHandler: vi.fn(),
  };
  const window = {
    webContents,
    loadURL: vi.fn().mockResolvedValue(undefined),
  };
  const BrowserWindow = vi.fn(function (_options: Record<string, unknown>) {
    return window;
  });
  const app = {
    isPackaged,
    getVersion: vi.fn(() => "1.0.0"),
    whenReady: vi.fn(() => {
      startupOrder.push("ready");
      return Promise.resolve();
    }),
    on: vi.fn(),
    quit: vi.fn(),
  };
  const protocol = {
    registerSchemesAsPrivileged: vi.fn(() => startupOrder.push("register")),
    handle: vi.fn(),
  };
  const onBeforeSendHeaders =
    vi.fn<
      (
        filter: Electron.WebRequestFilter,
        listener: (
          details: Electron.OnBeforeSendHeadersListenerDetails,
          callback: (response: Electron.BeforeSendResponse) => void,
        ) => void,
      ) => void
    >();
  const session = {
    defaultSession: { webRequest: { onBeforeSendHeaders } },
  };
  const net = { fetch: vi.fn() };
  const shell = { openExternal: vi.fn().mockResolvedValue(undefined) };
  const Menu = {
    buildFromTemplate: vi.fn(() => ({})),
    setApplicationMenu: vi.fn(),
  };
  const dialog = {
    showMessageBox: vi.fn().mockResolvedValue({ response: 1 }),
  };
  const autoUpdater = { on: vi.fn() };

  return {
    startupOrder,
    window,
    BrowserWindow,
    app,
    protocol,
    session,
    shell,
    runtime: {
      app,
      BrowserWindow,
      net,
      protocol,
      session,
      shell,
      Menu,
      dialog,
      autoUpdater,
    } as unknown as DesktopRuntime,
  };
}

describe("startDesktopApp", () => {
  it("AC-5: registers the secure app scheme before Electron is ready", async () => {
    const state = createRuntime();

    await startDesktopApp(state.runtime, {
      developmentServerUrl: DEVELOPMENT_SERVER_URL,
      rendererDirectory: "/app/web/dist",
    });

    expect(state.startupOrder).toEqual(["register", "ready"]);
    expect(state.protocol.registerSchemesAsPrivileged).toHaveBeenCalledWith([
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
  });

  it("sets the official site referrer on YouTube requests", async () => {
    const state = createRuntime();

    await startDesktopApp(state.runtime, {
      developmentServerUrl: DEVELOPMENT_SERVER_URL,
      rendererDirectory: "/app/web/dist",
    });

    const [filter, onBeforeSendHeaders] =
      state.session.defaultSession.webRequest.onBeforeSendHeaders.mock.calls[0];

    expect(filter).toEqual({
      urls: ["*://*.youtube.com/*", "*://*.youtube-nocookie.com/*"],
    });

    const callback = vi.fn<(response: Electron.BeforeSendResponse) => void>();
    onBeforeSendHeaders(
      {
        id: 1,
        url: "https://www.youtube.com/embed/video",
        method: "GET",
        resourceType: "subFrame",
        referrer: "",
        timestamp: 0,
        requestHeaders: { Accept: "text/html" },
      },
      callback,
    );

    expect(callback).toHaveBeenCalledWith({
      requestHeaders: {
        Accept: "text/html",
        Referer: "https://elixerfocus.com/",
      },
    });
  });

  it("AC-5: starts a sandboxed window on the development server", async () => {
    const state = createRuntime();

    await startDesktopApp(state.runtime, {
      developmentServerUrl: DEVELOPMENT_SERVER_URL,
      rendererDirectory: "/app/web/dist",
    });

    expect(state.BrowserWindow).toHaveBeenCalledWith(
      expect.objectContaining({
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true,
        },
      }),
    );
    expect(state.window.loadURL).toHaveBeenCalledWith(DEVELOPMENT_SERVER_URL);
    expect(state.app.on).toHaveBeenCalledWith(
      "window-all-closed",
      expect.any(Function),
    );
  });

  it("AC-1 and AC-5: serves packaged windows from the custom app origin", async () => {
    const state = createRuntime(true);

    await startDesktopApp(state.runtime, {
      developmentServerUrl: DEVELOPMENT_SERVER_URL,
      rendererDirectory: "/app/web/dist",
    });

    expect(state.protocol.handle).toHaveBeenCalledWith(
      APP_SCHEME,
      expect.any(Function),
    );
    expect(state.window.loadURL).toHaveBeenCalledWith(`${APP_ORIGIN}/`);

    const navigationHandler = state.window.webContents.on.mock.calls.find(
      ([eventName]) => eventName === "will-navigate",
    )?.[1] as (event: { preventDefault: () => void }, url: string) => void;
    const preventDefault = vi.fn();

    navigationHandler({ preventDefault }, `${APP_ORIGIN}/settings`);

    expect(preventDefault).not.toHaveBeenCalled();

    const rejectAlternateOrigin = vi.fn();
    navigationHandler(
      { preventDefault: rejectAlternateOrigin },
      `${APP_ORIGIN}:4949/settings`,
    );

    expect(rejectAlternateOrigin).toHaveBeenCalledOnce();
  });

  it("AC-5: blocks unexpected navigation and opens external web links in the system browser", async () => {
    const state = createRuntime();

    await startDesktopApp(state.runtime, {
      developmentServerUrl: DEVELOPMENT_SERVER_URL,
      rendererDirectory: "/app/web/dist",
    });

    const navigationHandler = state.window.webContents.on.mock.calls.find(
      ([eventName]) => eventName === "will-navigate",
    )?.[1] as (event: { preventDefault: () => void }, url: string) => void;
    const preventDefault = vi.fn();
    const allowDevelopmentNavigation = vi.fn();

    navigationHandler(
      { preventDefault: allowDevelopmentNavigation },
      `${DEVELOPMENT_SERVER_URL}/settings`,
    );
    navigationHandler({ preventDefault }, `${APP_ORIGIN}/settings`);

    navigationHandler({ preventDefault }, "https://example.com/");

    expect(allowDevelopmentNavigation).not.toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalledTimes(2);
    expect(state.shell.openExternal).toHaveBeenCalledWith(
      "https://example.com/",
    );
  });
});

describe("resolveRendererFilePath", () => {
  it("AC-5: keeps packaged asset paths inside the renderer directory", () => {
    const rendererDirectory = path.resolve("web/dist");

    expect(resolveRendererFilePath(rendererDirectory, "/assets/index.js")).toBe(
      path.join(rendererDirectory, "assets/index.js"),
    );
  });

  it("AC-5: rejects decoded traversal and malformed paths", () => {
    const rendererDirectory = path.resolve("web/dist");

    expect(
      resolveRendererFilePath(rendererDirectory, "/%2e%2e%2fsecrets.txt"),
    ).toBeNull();
    expect(resolveRendererFilePath(rendererDirectory, "/%E0%A4%A")).toBeNull();
  });
});

describe("createAppProtocolHandler", () => {
  it("AC-2: serves packaged assets from the renderer directory", async () => {
    const fetch = vi.fn((url: string) => Promise.resolve(new Response(url)));
    const handler = createAppProtocolHandler(
      RENDERER_FIXTURE_DIRECTORY,
      fetch as unknown as typeof import("electron").net.fetch,
    );

    const response = await handler({
      url: `${APP_ORIGIN}/assets/app.js`,
      headers: new Headers({ accept: "*/*" }),
    } as unknown as Request);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      pathToFileURL(path.join(RENDERER_FIXTURE_DIRECTORY, "assets/app.js"))
        .href,
    );
  });

  it("AC-2: returns the React entry point for history routes", async () => {
    const fetch = vi.fn((url: string) => Promise.resolve(new Response(url)));
    const handler = createAppProtocolHandler(
      RENDERER_FIXTURE_DIRECTORY,
      fetch as unknown as typeof import("electron").net.fetch,
    );

    const response = await handler({
      url: `${APP_ORIGIN}/settings/calendar`,
      headers: new Headers({ accept: "text/html" }),
    } as unknown as Request);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      pathToFileURL(path.join(RENDERER_FIXTURE_DIRECTORY, "index.html")).href,
    );
  });

  it("AC-2: does not replace missing assets with the React entry point", async () => {
    const fetch = vi.fn((url: string) => Promise.resolve(new Response(url)));
    const handler = createAppProtocolHandler(
      RENDERER_FIXTURE_DIRECTORY,
      fetch as unknown as typeof import("electron").net.fetch,
    );

    const response = await handler({
      url: `${APP_ORIGIN}/assets/missing.js`,
      headers: new Headers({ accept: "text/html" }),
    } as unknown as Request);

    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("AC-5: rejects requests from a noncanonical app origin", async () => {
    const fetch = vi.fn((url: string) => Promise.resolve(new Response(url)));
    const handler = createAppProtocolHandler(
      RENDERER_FIXTURE_DIRECTORY,
      fetch as unknown as typeof import("electron").net.fetch,
    );

    const response = await handler({
      url: `${APP_ORIGIN}:4949/`,
      headers: new Headers({ accept: "text/html" }),
    } as unknown as Request);

    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
});
