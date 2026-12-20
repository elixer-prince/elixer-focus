import { app, BrowserWindow, net, protocol, shell } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { startDesktopApp } from "./electron-shell.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

void startDesktopApp(
  { app, BrowserWindow, net, protocol, shell },
  {
    developmentServerUrl:
      process.env.VITE_DEV_SERVER_URL ?? "http://127.0.0.1:5173",
    rendererDirectory: app.isPackaged
      ? path.join(process.resourcesPath, "web", "dist")
      : path.resolve(currentDirectory, "../../web/dist"),
  },
);
