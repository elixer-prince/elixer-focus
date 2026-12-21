import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type TestInfo } from "@playwright/test";
import { _electron as electron } from "playwright";

import { APP_ORIGIN } from "../dist/electron-shell.js";

const RELEASE_DIRECTORY = fileURLToPath(
  new URL("../release/", import.meta.url),
);

async function findElectronExecutable(): Promise<string> {
  if (process.env.DESKTOP_ELECTRON_EXECUTABLE) {
    return path.resolve(process.env.DESKTOP_ELECTRON_EXECUTABLE);
  }

  const { version } = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  ) as { version: string };
  const releaseFiles = await readdir(RELEASE_DIRECTORY);
  const appImage = `Elixer.Focus-${version}.AppImage`;

  return releaseFiles.includes(appImage)
    ? path.join(RELEASE_DIRECTORY, appImage)
    : path.join(RELEASE_DIRECTORY, "linux-unpacked", "elixer-focus");
}

async function launchPackagedApp(testInfo: TestInfo) {
  const profileDirectory = testInfo.outputPath("user-data");
  await mkdir(profileDirectory, { recursive: true });

  const app = await electron.launch({
    executablePath: await findElectronExecutable(),
    args: [`--user-data-dir=${profileDirectory}`],
    env: { ...process.env, APPIMAGE_EXTRACT_AND_RUN: "1" },
    timeout: 60_000,
  });

  return { app, profileDirectory };
}

test("AC-1: launches the existing React experience in the packaged app", async ({}, testInfo) => {
  const { app, profileDirectory } = await launchPackagedApp(testInfo);

  try {
    const page = await app.firstWindow();
    const pageErrors: string[] = [];
    const failedAppAssets: string[] = [];

    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("requestfailed", (request) => {
      if (request.url().startsWith(APP_ORIGIN)) {
        failedAppAssets.push(request.url());
      }
    });

    await expect(
      page.getByRole("heading", { name: "Focus Session" }),
    ).toBeVisible();
    await expect(page.locator("body")).toHaveClass(/app-ready/);
    await expect(page.locator("#root")).not.toBeEmpty();
    expect(pageErrors).toEqual([]);
    expect(failedAppAssets).toEqual([]);
  } finally {
    await app.close();
    await rm(profileDirectory, { recursive: true, force: true });
  }
});

test("AC-2: reloads a nested React Router route", async ({}, testInfo) => {
  const { app, profileDirectory } = await launchPackagedApp(testInfo);

  try {
    const page = await app.firstWindow();
    const nestedRoute = `${APP_ORIGIN}/settings/time-format`;

    await page.goto(nestedRoute);
    await expect(
      page.getByRole("heading", { name: "Time Format" }),
    ).toBeVisible();

    await page.reload();

    await expect(page).toHaveURL(nestedRoute);
    await expect(
      page.getByRole("heading", { name: "Time Format" }),
    ).toBeVisible();
  } finally {
    await app.close();
    await rm(profileDirectory, { recursive: true, force: true });
  }
});

test("AC-4: persists localStorage and IndexedDB in the separate Electron profile", async ({}, testInfo) => {
  test.setTimeout(120_000);
  const { app: firstApp, profileDirectory } = await launchPackagedApp(testInfo);

  try {
    const firstPage = await firstApp.firstWindow();

    await firstPage.evaluate(async () => {
      localStorage.setItem("desktop-smoke-value", "persisted");

      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("desktop-smoke-database", 1);

        request.onupgradeneeded = () => {
          request.result.createObjectStore("records");
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("records", "readwrite");

          transaction.objectStore("records").put("persisted", "record");
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () => {
            database.close();
            reject(transaction.error);
          };
        };
      });
    });

    const userDataPath = await firstApp.evaluate(({ app }) =>
      app.getPath("userData"),
    );
    expect(path.resolve(userDataPath)).toBe(profileDirectory);
    await firstApp.close();

    const { app: restartedApp } = await launchPackagedApp(testInfo);

    try {
      const restartedPage = await restartedApp.firstWindow();
      const persistedValues = await restartedPage.evaluate(async () => {
        const localStorageValue = localStorage.getItem("desktop-smoke-value");
        const indexedDbValue = await new Promise<unknown>((resolve, reject) => {
          const request = indexedDB.open("desktop-smoke-database");

          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const database = request.result;
            const transaction = database.transaction("records", "readonly");
            const readRequest = transaction
              .objectStore("records")
              .get("record");

            readRequest.onerror = () => reject(readRequest.error);
            readRequest.onsuccess = () => resolve(readRequest.result);
            transaction.oncomplete = () => database.close();
          };
        });

        return { localStorageValue, indexedDbValue };
      });

      expect(persistedValues).toEqual({
        localStorageValue: "persisted",
        indexedDbValue: "persisted",
      });
    } finally {
      await restartedApp.close();
    }
  } finally {
    await rm(profileDirectory, { recursive: true, force: true });
  }
});

test("AC-5: keeps Node and Electron APIs out of renderer JavaScript", async ({}, testInfo) => {
  const { app, profileDirectory } = await launchPackagedApp(testInfo);

  try {
    const page = await app.firstWindow();
    const apiAccess = await page.evaluate(() => {
      const rendererWindow = window as Window & {
        electron?: unknown;
        require?: unknown;
      };

      return {
        electron: typeof rendererWindow.electron,
        require: typeof rendererWindow.require,
      };
    });

    expect(apiAccess).toEqual({
      electron: "undefined",
      require: "undefined",
    });
  } finally {
    await app.close();
    await rm(profileDirectory, { recursive: true, force: true });
  }
});
