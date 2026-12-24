import { expect, test, type Page } from "@playwright/test";

const expandMusicPlayer = async (page: Page) => {
  await expect(page.locator("body")).toHaveClass(/app-ready/);
  const musicPlayer = page.locator(".music-player[data-placement='sidebar']");
  await page.getByRole("navigation", { name: "Main navigation" }).hover();
  await expect(musicPlayer).toHaveAttribute("data-player-expanded", "true");
  await expect(musicPlayer).toHaveCSS("width", "248px");
};

test("collapsed sidebar player shows a centered music note in its shell", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveClass(/app-ready/);
  await page.mouse.move(600, 360);

  const musicPlayer = page.locator(".music-player[data-placement='sidebar']");
  const sidebar = page.getByRole("navigation", { name: "Main navigation" });
  const compactButton = page.getByRole("button", {
    name: "Toggle music playback",
  });

  await expect(musicPlayer).toHaveAttribute("data-player-expanded", "false");
  await expect(musicPlayer).toHaveCSS("width", "68px");
  await expect(musicPlayer).toHaveCSS("border-top-width", "1px");
  await expect(compactButton).toBeVisible();
  await expect(page.locator(".music-player-expanded-controls")).toBeHidden();

  const playerBox = await musicPlayer.boundingBox();
  const sidebarBox = await sidebar.boundingBox();
  const compactButtonBox = await compactButton.boundingBox();

  if (!playerBox || !sidebarBox || !compactButtonBox) {
    throw new Error("The collapsed sidebar player should be visible");
  }

  expect(
    Math.abs(
      playerBox.x + playerBox.width / 2 - (sidebarBox.x + sidebarBox.width / 2),
    ),
  ).toBeLessThan(1);
  expect(
    Math.abs(
      compactButtonBox.x +
        compactButtonBox.width / 2 -
        (playerBox.x + playerBox.width / 2),
    ),
  ).toBeLessThan(1);
});

test("mobile player keeps its full controls available", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toHaveClass(/app-ready/);

  const musicPlayer = page.locator(".music-player[data-placement='sidebar']");
  await expect(musicPlayer).toHaveCSS("width", "352px");
  await expect(
    page.getByRole("button", { name: "Music settings" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /play music button/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Toggle volume controls" }),
  ).toBeVisible();
});

test("play button starts playback on first click", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expandMusicPlayer(page);

  const playButton = page.getByRole("button", { name: /play music button/i });
  await expect(playButton).toBeVisible();

  const currentTrack = page.getByRole("group", { name: "Current track" });
  const settingsButton = page.getByRole("button", { name: "Music settings" });
  const volumeButton = page.getByRole("button", {
    name: "Toggle volume controls",
  });
  const trackLeft = await currentTrack.evaluate(
    (element) => element.getBoundingClientRect().left,
  );
  const settingsLeft = await settingsButton.evaluate(
    (element) => element.getBoundingClientRect().left,
  );
  const playLeft = await playButton.evaluate(
    (element) => element.getBoundingClientRect().left,
  );
  const volumeLeft = await volumeButton.evaluate(
    (element) => element.getBoundingClientRect().left,
  );
  expect(trackLeft).toBeLessThan(settingsLeft);
  expect(settingsLeft).toBeLessThan(playLeft);
  expect(playLeft).toBeLessThan(volumeLeft);

  await playButton.click();

  // After clicking play, the button should toggle to a pause button
  const pauseButton = page.getByRole("button", { name: /pause music button/i });
  await expect(pauseButton).toBeVisible();

  // The play button should no longer be visible
  await expect(playButton).toBeHidden();
});

test("pause button pauses playback", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expandMusicPlayer(page);

  const playButton = page.getByRole("button", { name: /play music button/i });
  await playButton.click();

  const pauseButton = page.getByRole("button", { name: /pause music button/i });
  await expect(pauseButton).toBeVisible();
  await pauseButton.click();

  await expect(playButton).toBeVisible();
});

test("expanded sidebar overlays the navbar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/dev/design-preview?view=shell");

  const sidebar = page.getByRole("navigation", { name: "Main navigation" });
  await page.getByRole("link", { name: "Feed" }).focus();
  await expect(sidebar).toHaveAttribute("data-expanded", "true");
  await expect(sidebar).toHaveCSS("width", "280px");

  const sidebarOwnsOverlap = await page.evaluate(() => {
    const element = document.elementFromPoint(100, 20);
    return element?.closest(".default-sidebar") !== null;
  });

  expect(sidebarOwnsOverlap).toBe(true);
});
