import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  net,
  protocol,
  session,
  shell,
} from "electron";
import electronUpdater from "electron-updater";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { startDesktopApp } from "./electron-shell.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const { autoUpdater } = electronUpdater;

void startDesktopApp(
  {
    app,
    BrowserWindow,
    dialog,
    Menu,
    net,
    protocol,
    session,
    shell,
    autoUpdater,
  },
  {
    developmentServerUrl:
      process.env.VITE_DEV_SERVER_URL ?? "http://127.0.0.1:5173",
    rendererDirectory: app.isPackaged
      ? path.join(process.resourcesPath, "web", "dist")
      : path.resolve(currentDirectory, "../../web/dist"),
    appImagePath: process.env.APPIMAGE,
  },
);
