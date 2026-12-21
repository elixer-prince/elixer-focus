import { test, expect } from "@playwright/test";

test("play button starts playback on first click", async ({ page }) => {
  await page.goto("/");

  const playButton = page.getByRole("button", { name: /play music button/i });
  await expect(playButton).toBeVisible();

  await playButton.click();

  // After clicking play, the button should toggle to a pause button
  const pauseButton = page.getByRole("button", { name: /pause music button/i });
  await expect(pauseButton).toBeVisible();

  // The play button should no longer be visible
  await expect(playButton).toBeHidden();
});

test("pause button pauses playback", async ({ page }) => {
  await page.goto("/");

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
  await page.getByRole("link", { name: "Home" }).focus();
  await expect(sidebar).toHaveAttribute("data-expanded", "true");
  await expect(sidebar).toHaveCSS("width", "280px");

  const sidebarOwnsOverlap = await page.evaluate(() => {
    const element = document.elementFromPoint(100, 20);
    return element?.closest(".default-sidebar") !== null;
  });

  expect(sidebarOwnsOverlap).toBe(true);
});
