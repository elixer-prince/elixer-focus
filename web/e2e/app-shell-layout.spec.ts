import { expect, test, type Page } from "@playwright/test";

const readShellGeometry = (page: Page) =>
  page.evaluate(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell")!;
    const sidebar = document.querySelector<HTMLElement>(".default-sidebar")!;
    const navbar = document.querySelector<HTMLElement>(
      ".design-preview > nav",
    )!;
    const content = document.querySelector<HTMLElement>(
      ".design-preview > main",
    )!;
    const player = document.querySelector<HTMLElement>(
      '.music-player[data-placement="sidebar"]',
    )!;
    const playerBounds = player.getBoundingClientRect();

    return {
      widthToken: getComputedStyle(shell)
        .getPropertyValue("--default-sidebar-width")
        .trim(),
      sidebarWidth: sidebar.getBoundingClientRect().width,
      navbarLeft: navbar.getBoundingClientRect().left,
      contentLeft: content.getBoundingClientRect().left,
      playerLeft: playerBounds.left,
      playerRight: playerBounds.right,
      playerHidden: player.hidden,
    };
  });

test("keeps expanded and collapsed shell widths aligned", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/design-preview?view=shell");

  const sidebar = page.getByRole("navigation", { name: "Main navigation" });
  await expect(sidebar).toBeVisible();

  const expectAlignment = (width: number) =>
    expect
      .poll(async () => {
        const geometry = await readShellGeometry(page);
        return {
          widthToken: geometry.widthToken,
          sidebarWidth: geometry.sidebarWidth,
          navbarLeft: geometry.navbarLeft,
          contentLeft: geometry.contentLeft,
        };
      })
      .toEqual({
        widthToken: `${width}px`,
        sidebarWidth: width,
        navbarLeft: width,
        contentLeft: width,
      });

  await expectAlignment(280);

  const expanded = await readShellGeometry(page);
  expect(expanded.playerHidden).toBe(false);
  expect(expanded.playerLeft).toBe(16);
  expect(expanded.playerRight).toBe(264);

  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expectAlignment(72);
  await expect(
    page.locator('.music-player[data-placement="sidebar"]'),
  ).toBeHidden();
});
