import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktopDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repositoryRoot = resolve(desktopDirectory, "..");
const releaseDirectory = resolve(desktopDirectory, "release");
const version = process.argv[2];

if (!version) {
  throw new Error(
    "The semantic release version is required to package the AppImage.",
  );
}

function runNpm(args) {
  const result = spawnSync("npm", args, {
    cwd: repositoryRoot,
    stdio: "inherit",
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

runNpm([
  "version",
  version,
  "--workspace=@elixer-focus/desktop",
  "--no-git-tag-version",
]);
runNpm(["run", "desktop:package:linux"]);

const appImages = readdirSync(releaseDirectory).filter((filename) =>
  filename.endsWith(".AppImage"),
);
const expectedSuffix = `-${version}.AppImage`;

if (appImages.length !== 1 || !appImages[0].endsWith(expectedSuffix)) {
  throw new Error(
    `Expected one AppImage ending with ${expectedSuffix} in ${releaseDirectory}, found ${appImages.join(", ") || "none"}.`,
  );
}
