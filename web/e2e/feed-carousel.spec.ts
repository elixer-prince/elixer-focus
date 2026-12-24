import { expect, test } from "@playwright/test";

test("media carousel responds to mouse dragging and arrow navigation", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const carousel = page.getByRole("group", {
    name: "carol's media carousel",
  });
  const counter = page.getByText("1/3", { exact: true });
  await expect(carousel).toBeVisible();
  await expect(counter).toBeVisible();

  const size = await carousel.evaluate((element) => ({
    width: element.clientWidth,
    height: element.clientHeight,
  }));
  const dragCarousel = async (startRatio: number, endRatio: number) => {
    await carousel.hover({
      position: { x: size.width * startRatio, y: size.height / 2 },
    });

    const rect = await carousel.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    });
    const startX = rect.x + rect.width * startRatio;
    const endX = rect.x + rect.width * endRatio;
    const centerY = rect.y + rect.height / 2;

    await page.mouse.move(startX, centerY);
    await page.mouse.down();
    await page.mouse.move(endX, centerY, { steps: 12 });
    await page.mouse.up();
  };

  await dragCarousel(0.75, 0.25);

  await expect(page.getByText("2/3", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Go to media 2" }),
  ).toHaveAttribute("aria-current", "true");

  await page.getByRole("button", { name: "Next media" }).click();
  await expect(page.getByText("3/3", { exact: true })).toBeVisible();

  await dragCarousel(0.25, 0.75);
  await expect(page.getByText("2/3", { exact: true })).toBeVisible();
});
