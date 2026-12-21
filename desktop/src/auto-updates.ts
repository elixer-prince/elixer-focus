import { constants } from "node:fs";
import { access } from "node:fs/promises";
import path from "node:path";

import type { AppUpdater } from "electron-updater";

export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const UPDATE_FEED_URL =
  "https://elixer-prince.github.io/elixer-focus/updates/";
export const GITHUB_RELEASES_URL =
  "https://github.com/elixer-prince/elixer-focus/releases";

export type UpdateChannel = "latest" | "beta" | "alpha";

type UpdateRuntime = {
  app: Pick<typeof import("electron").app, "isPackaged" | "getVersion">;
  Menu: typeof import("electron").Menu;
  dialog: Pick<typeof import("electron").dialog, "showMessageBox">;
  shell: Pick<typeof import("electron").shell, "openExternal">;
  updater: Pick<
    AppUpdater,
    | "autoDownload"
    | "autoInstallOnAppQuit"
    | "allowDowngrade"
    | "channel"
    | "checkForUpdates"
    | "on"
    | "quitAndInstall"
    | "setFeedURL"
  >;
  appImagePath?: string;
  isAppImageWritable?: (appImagePath: string) => Promise<boolean>;
  scheduleInterval?: (callback: () => void, delay: number) => unknown;
};

export function getUpdateChannel(version: string): UpdateChannel | null {
  const match = version.match(
    /^\d+\.\d+\.\d+(?:-([0-9A-Za-z-]+)(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  );

  if (!match) {
    return null;
  }

  const prereleaseChannel = match[1];

  if (prereleaseChannel === undefined) {
    return "latest";
  }

  return prereleaseChannel === "alpha" || prereleaseChannel === "beta"
    ? prereleaseChannel
    : null;
}

export async function isAppImageWritable(
  appImagePath: string | undefined,
): Promise<boolean> {
  if (!appImagePath) {
    return false;
  }

  try {
    await access(appImagePath, constants.W_OK);
    await access(path.dirname(appImagePath), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function setupDesktopAutoUpdates(runtime: UpdateRuntime): void {
  if (!runtime.app.isPackaged) {
    return;
  }

  let manualCheckPending = false;
  let checkInProgress = false;

  const showManualUpdateUnavailable = async (reason: string): Promise<void> => {
    try {
      const { response } = await runtime.dialog.showMessageBox({
        type: "info",
        title: "Elixer Focus updates",
        message: reason,
        buttons: ["Open GitHub Releases", "Close"],
        defaultId: 0,
        cancelId: 1,
      });

      if (response === 0) {
        await runtime.shell.openExternal(GITHUB_RELEASES_URL);
      }
    } catch (error) {
      console.error("Could not open the manual update dialog:", error);
    }
  };

  const showManualCheckError = (): void => {
    manualCheckPending = false;
    void runtime.dialog
      .showMessageBox({
        type: "error",
        title: "Elixer Focus updates",
        message:
          "Could not check for updates. Check your connection and try again.",
        buttons: ["Close"],
      })
      .catch((error: unknown) => {
        console.error("Could not display the update error dialog:", error);
      });
  };

  const handleUpdateError = (error: unknown): void => {
    console.error("Desktop update failed:", error);

    if (manualCheckPending) {
      showManualCheckError();
    }
  };

  const checkForUpdates = async (manual: boolean): Promise<void> => {
    if (!runtime.appImagePath) {
      if (manual) {
        await showManualUpdateUnavailable(
          "Automatic updates are available only when Elixer Focus is running as an AppImage. You can download a release manually.",
        );
      }

      return;
    }

    const channel = getUpdateChannel(runtime.app.getVersion());

    if (!channel) {
      if (manual) {
        await showManualUpdateUnavailable(
          "This release channel does not support automatic updates. You can download a release manually.",
        );
      }

      return;
    }

    if (checkInProgress) {
      manualCheckPending ||= manual;
      return;
    }

    checkInProgress = true;

    try {
      const canReplaceAppImage = await (
        runtime.isAppImageWritable ?? isAppImageWritable
      )(runtime.appImagePath);

      if (!canReplaceAppImage) {
        const manualFallbackRequested = manual || manualCheckPending;
        manualCheckPending = false;

        if (manualFallbackRequested) {
          await showManualUpdateUnavailable(
            "This AppImage or its folder is not writable, so it cannot update itself. Move it to a folder you can edit, or download a release manually.",
          );
        }

        return;
      }

      manualCheckPending ||= manual;
      await runtime.updater.checkForUpdates();
    } catch (error) {
      handleUpdateError(error);
    } finally {
      checkInProgress = false;
    }
  };

  runtime.updater.on("error", handleUpdateError);

  runtime.Menu.setApplicationMenu(
    runtime.Menu.buildFromTemplate([
      {
        label: "Help",
        submenu: [
          {
            label: "Check for Updates",
            click: () => {
              void checkForUpdates(true);
            },
          },
        ],
      },
    ]),
  );

  if (!runtime.appImagePath) {
    return;
  }

  const channel = getUpdateChannel(runtime.app.getVersion());

  if (!channel) {
    return;
  }

  runtime.updater.channel = channel;
  runtime.updater.allowDowngrade = false;
  runtime.updater.autoDownload = true;
  runtime.updater.autoInstallOnAppQuit = true;
  runtime.updater.setFeedURL({ provider: "generic", url: UPDATE_FEED_URL });

  runtime.updater.on("update-not-available", (info) => {
    if (!manualCheckPending) {
      return;
    }

    manualCheckPending = false;
    void runtime.dialog
      .showMessageBox({
        type: "info",
        title: "Elixer Focus updates",
        message: `You are using the latest version (${info.version}).`,
        buttons: ["Close"],
      })
      .catch((error: unknown) => {
        console.error("Could not display the update status dialog:", error);
      });
  });

  runtime.updater.on("update-downloaded", (info) => {
    manualCheckPending = false;
    void runtime.dialog
      .showMessageBox({
        type: "info",
        title: "Elixer Focus update ready",
        message: `Version ${info.version} has downloaded. Restart Elixer Focus to install it now, or choose Later to keep working and install it the next time you quit.`,
        buttons: ["Restart now", "Later"],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0) {
          runtime.updater.quitAndInstall();
        }
      })
      .catch((error: unknown) => {
        console.error("Could not display the downloaded update dialog:", error);
      });
  });

  void checkForUpdates(false);
  (runtime.scheduleInterval ?? globalThis.setInterval)(() => {
    void checkForUpdates(false);
  }, UPDATE_CHECK_INTERVAL_MS);
}
