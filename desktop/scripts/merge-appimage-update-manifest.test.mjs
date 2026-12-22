import { describe, expect, it } from "vitest";

import { selectNewerUpdateManifest } from "./merge-appimage-update-manifest.mjs";

describe("merge AppImage update manifest", () => {
  it("keeps the published manifest when a delayed release is older", () => {
    const publishedManifest = "version: 1.10.0-alpha.1\n";
    const delayedManifest = "version: 1.9.0-alpha.23\n";

    expect(selectNewerUpdateManifest(publishedManifest, delayedManifest)).toBe(
      publishedManifest,
    );
  });

  it("chooses a newer alpha release by numeric prerelease version", () => {
    const publishedManifest = "version: 1.9.0-alpha.9\n";
    const candidateManifest = "version: 1.9.0-alpha.10\n";

    expect(
      selectNewerUpdateManifest(publishedManifest, candidateManifest),
    ).toBe(candidateManifest);
  });

  it("uses the candidate manifest when there is no published manifest", () => {
    const candidateManifest = "version: 1.9.0-alpha.10\n";

    expect(selectNewerUpdateManifest(undefined, candidateManifest)).toBe(
      candidateManifest,
    );
  });
});
