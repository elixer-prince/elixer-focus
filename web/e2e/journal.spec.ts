import { expect, test } from "@playwright/test";

test("double clicking the last preview line keeps the caret visible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 652, height: 560 });
  await page.goto("/my/journal");
  await expect(page.getByRole("heading", { name: "Journal" })).toBeVisible();

  const markdown = [
    "# Heading 1",
    "",
    "```js",
    "const age = 5;",
    "```",
    "",
    "`age`",
    "",
    "<!-- This is a comment -->",
    "",
    "<!-- This is a comment -->",
    "",
    "%% This should be styled to look like the HTML comment. %%",
    "",
    "<!-- This is a comment -->",
    "",
    "This is %% Obsidian comment ... %% regular <!-- HTML comment ... --> text with comments inside it.",
  ].join("\n");
  await page.getByRole("button", { name: "Edit" }).click();

  const editor = page.locator('.cm-content[contenteditable="true"]');
  await editor.fill(markdown);
  await page.waitForTimeout(1100);
  await page.getByRole("button", { name: "View" }).click();

  const previewLine = page
    .locator(".cm-content .cm-line")
    .filter({ hasText: "This is regular text with comments inside it." })
    .last();
  await expect(previewLine).toBeVisible();
  await previewLine.scrollIntoViewIfNeeded();
  await previewLine.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const targetY = window.innerHeight - 32;
    window.scrollTo({
      top: window.scrollY + rect.top + rect.height / 2 - targetY,
      behavior: "instant",
    });
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

  const clickPoint = await previewLine.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();
    while (textNode && !textNode.textContent?.includes("inside")) {
      textNode = walker.nextNode();
    }
    if (!textNode) throw new Error("Target word is not rendered");

    const text = textNode.textContent ?? "";
    const offset = text.indexOf("inside") + 3;
    const range = document.createRange();
    range.setStart(textNode, offset);
    range.collapse(true);
    const rect = range.getBoundingClientRect();

    return { x: rect.x, y: rect.y + rect.height / 2 };
  });
  const clickTarget = await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    return {
      className: target instanceof HTMLElement ? target.className : null,
      isPreviewText: Boolean(target?.closest(".cm-content")),
    };
  }, clickPoint);
  expect(
    clickTarget.isPreviewText,
    JSON.stringify({ clickPoint, clickTarget }),
  ).toBe(true);

  await page.mouse.dblclick(clickPoint.x, clickPoint.y);
  await expect(editor).toBeFocused();

  const caret = await page.evaluate(() => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) throw new Error("Caret selection is missing");

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    return {
      top: rect.top,
      bottom: rect.bottom,
      viewportHeight: window.innerHeight,
      isCollapsed: selection.isCollapsed,
    };
  });

  expect(caret.isCollapsed).toBe(true);
  expect(caret.top).toBeGreaterThanOrEqual(0);
  expect(caret.bottom).toBeLessThanOrEqual(caret.viewportHeight);
  expect(Math.abs(caret.top - clickPoint.y)).toBeLessThan(3);

  await page.keyboard.type("X");
  await expect(editor).toContainText("insXide it");
});
