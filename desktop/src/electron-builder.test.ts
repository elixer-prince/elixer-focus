import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const builderConfig = readFileSync(
  new URL("../electron-builder.yml", import.meta.url),
  "utf8",
);
const linuxConfig = builderConfig.match(
  /(?:^|\n)linux:\n((?:[ \t].*(?:\n|$))*)/,
)?.[1];

describe("electron-builder configuration", () => {
  it("disables automatic publishing for Linux packages", () => {
    expect(linuxConfig).toMatch(/^  publish: null$/m);
  });
});
