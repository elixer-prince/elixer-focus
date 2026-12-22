import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function parseVersion(version) {
  const match = version.match(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  );

  if (!match) {
    throw new Error(`Invalid update manifest version: ${version}.`);
  }

  const prerelease = match[4]?.split(".");

  if (
    prerelease?.some(
      (identifier) => /^\d+$/.test(identifier) && /^0\d/.test(identifier),
    )
  ) {
    throw new Error(`Invalid update manifest version: ${version}.`);
  }

  return {
    core: match.slice(1, 4).map(BigInt),
    prerelease,
  };
}

export function compareVersions(leftVersion, rightVersion) {
  const left = parseVersion(leftVersion);
  const right = parseVersion(rightVersion);

  for (let index = 0; index < left.core.length; index += 1) {
    if (left.core[index] !== right.core[index]) {
      return left.core[index] < right.core[index] ? -1 : 1;
    }
  }

  if (!left.prerelease || !right.prerelease) {
    if (left.prerelease === right.prerelease) {
      return 0;
    }

    return left.prerelease ? -1 : 1;
  }

  const identifierCount = Math.min(
    left.prerelease.length,
    right.prerelease.length,
  );

  for (let index = 0; index < identifierCount; index += 1) {
    const leftIdentifier = left.prerelease[index];
    const rightIdentifier = right.prerelease[index];
    const leftIsNumeric = /^\d+$/.test(leftIdentifier);
    const rightIsNumeric = /^\d+$/.test(rightIdentifier);

    if (leftIsNumeric && rightIsNumeric) {
      const leftNumber = BigInt(leftIdentifier);
      const rightNumber = BigInt(rightIdentifier);

      if (leftNumber !== rightNumber) {
        return leftNumber < rightNumber ? -1 : 1;
      }
    } else if (leftIsNumeric !== rightIsNumeric) {
      return leftIsNumeric ? -1 : 1;
    } else if (leftIdentifier !== rightIdentifier) {
      return leftIdentifier < rightIdentifier ? -1 : 1;
    }
  }

  if (left.prerelease.length === right.prerelease.length) {
    return 0;
  }

  return left.prerelease.length < right.prerelease.length ? -1 : 1;
}

function getManifestVersion(manifest) {
  const version = manifest.match(/^version:[ \t]*([^\s]+)[ \t]*$/m)?.[1];

  if (!version) {
    throw new Error("Update manifest does not contain a version.");
  }

  return version;
}

export function selectNewerUpdateManifest(
  publishedManifest,
  candidateManifest,
) {
  const candidateVersion = getManifestVersion(candidateManifest);
  parseVersion(candidateVersion);

  if (!publishedManifest) {
    return candidateManifest;
  }

  const publishedVersion = getManifestVersion(publishedManifest);

  return compareVersions(candidateVersion, publishedVersion) > 0
    ? candidateManifest
    : publishedManifest;
}

function main() {
  const [candidatePath, targetPath] = process.argv.slice(2);

  if (!candidatePath || !targetPath) {
    throw new Error(
      "The candidate manifest and target path are required to merge update metadata.",
    );
  }

  const candidateManifest = readFileSync(candidatePath, "utf8");
  const publishedManifest = existsSync(targetPath)
    ? readFileSync(targetPath, "utf8")
    : undefined;
  const selectedManifest = selectNewerUpdateManifest(
    publishedManifest,
    candidateManifest,
  );

  mkdirSync(dirname(targetPath), { recursive: true });
  writeFileSync(targetPath, selectedManifest);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
