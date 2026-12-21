import { describe, expect, it } from "vitest";

import {
  createUpdateManifest,
  getReleaseChannel,
} from "./prepare-appimage-update-manifest.mjs";

const SHA512 = "qwertyuiopasdfghjklzxcvbnm0123456789+/=";

describe("prepare AppImage update manifest", () => {
  it.each([
    ["2.0.0", "latest"],
    ["2.0.0-beta.3", "beta"],
    ["2.0.0-alpha.17", "alpha"],
  ])("maps release %s to the %s channel", (version, channel) => {
    expect(getReleaseChannel(version)).toBe(channel);
  });

  it("rejects unsupported prerelease channels", () => {
    expect(() => getReleaseChannel("2.0.0-rc.1")).toThrow(
      "Unsupported desktop release version",
    );
  });

  it("rewrites every asset reference to the matching release and preserves its hash", () => {
    const manifest = [
      "version: 2.0.0-alpha.17",
      "files:",
      "  - url: elixer-focus-2.0.0-alpha.17.AppImage",
      `    sha512: ${SHA512}`,
      "path: elixer-focus-2.0.0-alpha.17.AppImage",
      `sha512: ${SHA512}`,
      "",
    ].join("\n");

    const updateManifest = createUpdateManifest({
      manifest,
      version: "2.0.0-alpha.17",
      appImageName: "elixer focus-2.0.0-alpha.17.AppImage",
      sha512: SHA512,
    });
    const assetUrl =
      "https://github.com/elixer-prince/elixer-focus/releases/download/v2.0.0-alpha.17/elixer%20focus-2.0.0-alpha.17.AppImage";

    expect(updateManifest.match(new RegExp(assetUrl, "g"))).toHaveLength(2);
    expect(updateManifest.match(new RegExp(SHA512, "g"))).toHaveLength(2);
  });

  it("rejects generated metadata whose hash or version does not match the release", () => {
    expect(() =>
      createUpdateManifest({
        manifest: "version: 2.0.0\npath: app.AppImage\nsha512: wrong\n",
        version: "2.0.0",
        appImageName: "app.AppImage",
        sha512: SHA512,
      }),
    ).toThrow("does not contain the SHA512 hash");

    expect(() =>
      createUpdateManifest({
        manifest: "version: 1.0.0\npath: app.AppImage\nsha512: hash\n",
        version: "2.0.0",
        appImageName: "app.AppImage",
        sha512: "hash",
      }),
    ).toThrow("Expected update metadata for 2.0.0");
  });
});
