import { EventEmitter } from "node:events";

import type { MenuItemConstructorOptions } from "electron";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GITHUB_RELEASES_URL,
  UPDATE_CHECK_INTERVAL_MS,
  UPDATE_FEED_URL,
  getUpdateChannel,
  isAppImageWritable,
  setupDesktopAutoUpdates,
} from "./auto-updates.js";

function createHarness({
  isPackaged = true,
  version = "2.0.0-alpha.1",
  appImagePath = "/tmp/elixer-focus.AppImage",
  writable = true,
  writableCheck,
  dialogResponse = 1,
}: {
  isPackaged?: boolean;
  version?: string;
  appImagePath?: string | undefined;
  writable?: boolean;
  writableCheck?: () => Promise<boolean>;
  dialogResponse?: number;
} = {}) {
  let menuTemplate: MenuItemConstructorOptions[] = [];
  const updater = Object.assign(new EventEmitter(), {
    autoDownload: false,
    autoInstallOnAppQuit: false,
    allowDowngrade: false,
    channel: null as string | null,
    checkForUpdates: vi.fn().mockResolvedValue(null),
    quitAndInstall: vi.fn(),
    setFeedURL: vi.fn(),
  });
  const Menu = {
    buildFromTemplate: vi.fn((template: MenuItemConstructorOptions[]) => {
      menuTemplate = template;
      return {};
    }),
    setApplicationMenu: vi.fn(),
  };
  const dialog = {
    showMessageBox: vi
      .fn()
      .mockResolvedValue({ response: dialogResponse, checkboxChecked: false }),
  };
  const shell = { openExternal: vi.fn().mockResolvedValue(undefined) };
  const scheduleInterval = vi.fn();

  setupDesktopAutoUpdates({
    app: {
      isPackaged,
      getVersion: () => version,
    },
    Menu,
    dialog,
    shell,
    updater,
    appImagePath,
    isAppImageWritable: writableCheck ?? (async () => writable),
    scheduleInterval,
  } as unknown as Parameters<typeof setupDesktopAutoUpdates>[0]);

  const triggerManualCheck = () => {
    const helpMenu = menuTemplate.find((item) => item.label === "Help");
    const helpItems = helpMenu?.submenu as MenuItemConstructorOptions[];
    const checkForUpdates = helpItems?.find(
      (item) => item.label === "Check for Updates",
    );

    checkForUpdates?.click?.({} as never, undefined, {} as never);
  };

  return {
    appImagePath,
    dialog,
    menuTemplate: () => menuTemplate,
    Menu,
    scheduleInterval,
    shell,
    triggerManualCheck,
    updater,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getUpdateChannel", () => {
  it.each([
    ["2.0.0", "latest"],
    ["2.0.0+build.5", "latest"],
    ["2.0.0-beta.3", "beta"],
    ["2.0.0-alpha.17", "alpha"],
    ["2.0.0-rc.1", null],
    ["invalid", null],
  ] as const)("maps %s to %s", (version, channel) => {
    expect(getUpdateChannel(version)).toBe(channel);
  });
});

describe("isAppImageWritable", () => {
  it("rejects a missing AppImage path", async () => {
    await expect(isAppImageWritable(undefined)).resolves.toBe(false);
  });
});

describe("setupDesktopAutoUpdates", () => {
  it("does not configure an updater in development", () => {
    const state = createHarness({ isPackaged: false });

    expect(state.Menu.setApplicationMenu).not.toHaveBeenCalled();
    expect(state.updater.setFeedURL).not.toHaveBeenCalled();
    expect(state.updater.checkForUpdates).not.toHaveBeenCalled();
    expect(state.scheduleInterval).not.toHaveBeenCalled();
  });

  it("does not contact the update feed for packaged non AppImage launches", () => {
    const state = createHarness({ appImagePath: "" });

    expect(state.Menu.setApplicationMenu).toHaveBeenCalledOnce();
    expect(state.updater.setFeedURL).not.toHaveBeenCalled();
    expect(state.updater.checkForUpdates).not.toHaveBeenCalled();
    expect(state.scheduleInterval).not.toHaveBeenCalled();
  });

  it("uses the packaged channel, checks at startup, and schedules daily checks", async () => {
    const state = createHarness();

    await vi.waitFor(() => {
      expect(state.updater.checkForUpdates).toHaveBeenCalledOnce();
    });

    expect(state.updater.channel).toBe("alpha");
    expect(state.updater.allowDowngrade).toBe(false);
    expect(state.updater.autoDownload).toBe(true);
    expect(state.updater.autoInstallOnAppQuit).toBe(true);
    expect(state.updater.setFeedURL).toHaveBeenCalledWith({
      provider: "generic",
      url: UPDATE_FEED_URL,
    });
    expect(state.scheduleInterval).toHaveBeenCalledWith(
      expect.any(Function),
      UPDATE_CHECK_INTERVAL_MS,
    );
    expect(state.menuTemplate()[0]).toMatchObject({
      label: "Help",
      submenu: [{ label: "Check for Updates", click: expect.any(Function) }],
    });
  });

  it("does not contact the feed when the AppImage is not writable", async () => {
    const state = createHarness({ writable: false, dialogResponse: 0 });

    await vi.waitFor(() => {
      expect(state.scheduleInterval).toHaveBeenCalledOnce();
    });

    expect(state.updater.checkForUpdates).not.toHaveBeenCalled();

    state.triggerManualCheck();

    await vi.waitFor(() => {
      expect(state.dialog.showMessageBox).toHaveBeenCalledWith(
        expect.objectContaining({
          buttons: ["Open GitHub Releases", "Close"],
          message: expect.stringContaining("not writable"),
        }),
      );
    });
    expect(state.shell.openExternal).toHaveBeenCalledWith(GITHUB_RELEASES_URL);
  });

  it("offers manual recovery when the startup check is in progress", async () => {
    let resolveWritable!: (writable: boolean) => void;
    const writableCheck = new Promise<boolean>((resolve) => {
      resolveWritable = resolve;
    });
    const state = createHarness({
      writableCheck: () => writableCheck,
      dialogResponse: 1,
    });

    state.triggerManualCheck();
    resolveWritable(false);

    await vi.waitFor(() => {
      expect(state.dialog.showMessageBox).toHaveBeenCalledWith(
        expect.objectContaining({
          buttons: ["Open GitHub Releases", "Close"],
          message: expect.stringContaining("not writable"),
        }),
      );
    });
    expect(state.updater.checkForUpdates).not.toHaveBeenCalled();
  });

  it("shows an up to date dialog after a manual check", async () => {
    const state = createHarness();

    await vi.waitFor(() => {
      expect(state.updater.checkForUpdates).toHaveBeenCalledOnce();
    });
    state.triggerManualCheck();

    await vi.waitFor(() => {
      expect(state.updater.checkForUpdates).toHaveBeenCalledTimes(2);
    });
    state.updater.emit("update-not-available", { version: "2.0.0-alpha.1" });

    expect(state.dialog.showMessageBox).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "You are using the latest version (2.0.0-alpha.1).",
      }),
    );
  });

  it("keeps automatic errors quiet and shows an error for a manual check", async () => {
    const state = createHarness();
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await vi.waitFor(() => {
      expect(state.updater.checkForUpdates).toHaveBeenCalledOnce();
    });
    state.updater.emit("error", new Error("offline"));
    expect(state.dialog.showMessageBox).not.toHaveBeenCalled();

    state.triggerManualCheck();
    await vi.waitFor(() => {
      expect(state.updater.checkForUpdates).toHaveBeenCalledTimes(2);
    });
    state.updater.emit("error", new Error("offline"));

    expect(state.dialog.showMessageBox).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "error",
        message: expect.stringContaining("Could not check for updates"),
      }),
    );
    expect(consoleError).toHaveBeenCalled();
  });

  it("asks before installing a downloaded update and defers when Later is chosen", async () => {
    const state = createHarness({ dialogResponse: 0 });

    await vi.waitFor(() => {
      expect(state.updater.checkForUpdates).toHaveBeenCalledOnce();
    });
    state.updater.emit("update-downloaded", { version: "2.0.0-alpha.2" });
    await vi.waitFor(() => {
      expect(state.updater.quitAndInstall).toHaveBeenCalledOnce();
    });

    const laterState = createHarness({ dialogResponse: 1 });

    await vi.waitFor(() => {
      expect(laterState.updater.checkForUpdates).toHaveBeenCalledOnce();
    });
    laterState.updater.emit("update-downloaded", { version: "2.0.0-alpha.2" });

    expect(laterState.dialog.showMessageBox).toHaveBeenCalledWith(
      expect.objectContaining({
        buttons: ["Restart now", "Later"],
        message: expect.stringContaining("Version 2.0.0-alpha.2"),
      }),
    );
    await Promise.resolve();
    expect(laterState.updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it("does not make update requests for unsupported packaged launch channels", () => {
    const state = createHarness({ version: "2.0.0-rc.1" });

    expect(state.updater.checkForUpdates).not.toHaveBeenCalled();
    expect(state.updater.setFeedURL).not.toHaveBeenCalled();
    expect(state.scheduleInterval).not.toHaveBeenCalled();
  });
});
