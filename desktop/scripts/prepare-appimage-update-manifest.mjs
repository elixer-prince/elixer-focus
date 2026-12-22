import { createHash } from "node:crypto";
import {
  appendFileSync,
  createReadStream,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = resolve(desktopDirectory, "..");
const releaseDirectory = resolve(desktopDirectory, "release");
const updateFeedDirectory = resolve(
  process.env.DESKTOP_UPDATE_FEED_OUTPUT_DIR ??
    resolve(releaseDirectory, "update-feed"),
);

export function getReleaseChannel(version) {
  if (/^\d+\.\d+\.\d+(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(version)) {
    return "latest";
  }

  const prereleaseChannel = version.match(
    /^\d+\.\d+\.\d+-([0-9A-Za-z-]+)(?:\.[0-9A-Za-z-]+)*(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  )?.[1];

  if (prereleaseChannel === "alpha" || prereleaseChannel === "beta") {
    return prereleaseChannel;
  }

  throw new Error(`Unsupported desktop release version: ${version}.`);
}

export function createUpdateManifest({
  manifest,
  version,
  appImageName,
  sha512,
}) {
  const manifestVersion = manifest.match(
    /^version:[ \t]*["']?([^"'\s]+)["']?[ \t]*$/m,
  )?.[1];

  if (manifestVersion !== version) {
    throw new Error(
      `Expected update metadata for ${version}, received ${manifestVersion ?? "no version"}.`,
    );
  }

  const manifestHashes = [
    ...manifest.matchAll(/^[ \t]*sha512:[ \t]*["']?([^"'\s]+)["']?[ \t]*$/gm),
  ].map((match) => match[1]);

  if (!manifestHashes.includes(sha512)) {
    throw new Error(
      `Generated update metadata does not contain the SHA512 hash for ${appImageName}.`,
    );
  }

  const assetUrl = `https://github.com/elixer-prince/elixer-focus/releases/download/v${encodeURIComponent(version)}/${encodeURIComponent(appImageName)}`;
  let updatedReferences = 0;
  const updatedManifest = manifest.replace(
    /^([ \t]*(?:-[ \t]*)?(?:url|path):[ \t]*).*$/gm,
    (_line, prefix) => {
      updatedReferences += 1;
      return `${prefix}${JSON.stringify(assetUrl)}`;
    },
  );

  if (updatedReferences === 0) {
    throw new Error("Generated update metadata contains no asset URL or path.");
  }

  return updatedManifest;
}

async function hashFile(filePath) {
  const hash = createHash("sha512");

  for await (const chunk of createReadStream(filePath)) {
    hash.update(chunk);
  }

  return hash.digest("base64");
}

async function main() {
  const version = process.argv[2];

  if (!version) {
    throw new Error(
      "The semantic release version is required to prepare update metadata.",
    );
  }

  const channel = getReleaseChannel(version);
  const appImages = readdirSync(releaseDirectory).filter((filename) =>
    filename.endsWith(`-${version}.AppImage`),
  );

  if (appImages.length !== 1) {
    throw new Error(
      `Expected one AppImage ending with -${version}.AppImage in ${releaseDirectory}, found ${appImages.join(", ") || "none"}.`,
    );
  }

  const appImageName = appImages[0];
  const appImagePath = resolve(releaseDirectory, appImageName);
  const sourceManifestPath = resolve(releaseDirectory, `${channel}-linux.yml`);
  const sourceManifest = readFileSync(sourceManifestPath, "utf8");
  const updateManifest = createUpdateManifest({
    manifest: sourceManifest,
    version,
    appImageName,
    sha512: await hashFile(appImagePath),
  });
  const updateFeedManifestPath = resolve(
    updateFeedDirectory,
    `${channel}-linux.yml`,
  );

  mkdirSync(updateFeedDirectory, { recursive: true });
  writeFileSync(updateFeedManifestPath, updateManifest);

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `update_feed_manifest=${relative(repositoryRoot, updateFeedManifestPath)}\n`,
    );
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
