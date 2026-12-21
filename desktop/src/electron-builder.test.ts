import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const builderConfig = readFileSync(
  new URL("../electron-builder.yml", import.meta.url),
  "utf8",
);
const linuxConfig = builderConfig.match(
  /(?:^|\n)linux:\n((?:[ \t].*(?:\n|$))*)/,
)?.[1];
const desktopPackage = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { scripts: { "package:linux": string } };

describe("electron-builder configuration", () => {
  it("uses the canonical AppImage filename published on GitHub", () => {
    expect(builderConfig).toMatch(
      /^artifactName: Elixer\.Focus-\$\{version\}\.\$\{ext\}$/m,
    );
  });

  it("generates channel metadata without enabling automatic publishing", () => {
    expect(builderConfig).toMatch(/^publish:\n  provider: generic$/m);
    expect(builderConfig).toContain(
      "url: https://elixer-prince.github.io/elixer-focus/updates/",
    );
    expect(builderConfig).toMatch(
      /^generateUpdatesFilesForAllChannels: true$/m,
    );
    expect(linuxConfig).not.toMatch(/^  publish: null$/m);
    expect(desktopPackage.scripts["package:linux"]).toContain(
      "--publish never",
    );
  });
});
