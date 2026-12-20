import { test, expect, type Locator, type Page } from "@playwright/test";

// boundingBox() is document relative while page.mouse uses viewport
// coordinates, so centers must come from getBoundingClientRect() instead.
const viewportCenter = (locator: Locator) =>
  locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
    };
  });

const openTaskDrawer = async (page: Page) => {
  await page.getByRole("button", { name: "Open tasks" }).click();
  const drawer = page.getByRole("dialog", { name: "Tasks" });
  await expect(drawer).toBeVisible();
  return drawer;
};

const createTask = async (page: Page, title: string) => {
  const input = page.getByRole("textbox", { name: "New task title" });
  await input.fill(title);
  await input.press("Enter");
  await expect(page.getByText(title, { exact: true })).toBeVisible();
};

// Clear persisted tasks storage before each test to ensure isolation
test.beforeEach(async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    localStorage.removeItem("tasks-storage");
  });
});

test("legacy tasks route opens the drawer with all five categories", async ({
  page,
}) => {
  await page.goto("/tasks", { waitUntil: "domcontentloaded" });

  const drawer = page.getByRole("dialog", { name: "Tasks" });
  await expect(drawer).toBeVisible();

  const categories = [
    "Urgent and Important",
    "Not Urgent but Important",
    "Urgent but Not Important",
    "Not Urgent nor Important",
    "Uncategorised",
  ];
  const categoryTabs = drawer
    .getByRole("tablist", { name: "Task categories" })
    .getByRole("tab");
  await expect(categoryTabs).toHaveCount(categories.length);
  for (const category of categories) {
    await expect(
      drawer.getByRole("tab", { name: category, exact: true }),
    ).toBeVisible();
  }
  await expect(
    drawer.getByRole("tab", { name: "Uncategorised" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("can add a task to a category", async ({ page }) => {
  const drawer = await openTaskDrawer(page);
  await drawer.getByRole("tab", { name: "Urgent and Important" }).click();
  await createTask(page, "Test task for drag and drop");

  await expect(drawer.getByRole("tabpanel")).toContainText(
    "Test task for drag and drop",
  );
});

test("can add multiple tasks to a category", async ({ page }) => {
  const drawer = await openTaskDrawer(page);
  await drawer.getByRole("tab", { name: "Urgent and Important" }).click();
  await createTask(page, "First task");
  await createTask(page, "Second task");

  await expect(drawer.getByRole("tabpanel")).toContainText("First task");
  await expect(drawer.getByRole("tabpanel")).toContainText("Second task");
});

test("tasks have drag handles", async ({ page }) => {
  const drawer = await openTaskDrawer(page);
  await createTask(page, "Draggable task");

  const task = drawer.getByRole("listitem").filter({
    hasText: "Draggable task",
  });
  await expect(
    task.getByRole("button", { name: "Drag to reorder" }),
  ).toBeVisible();
});

test("task drawer header is visible", async ({ page }) => {
  const drawer = await openTaskDrawer(page);
  await expect(
    drawer.getByRole("heading", { name: "Tasks", exact: true }),
  ).toBeVisible();
});

test("task creation stays disabled during a pointer drag and resumes after cancel", async ({
  page,
}) => {
  const drawer = await openTaskDrawer(page);
  const input = page.getByRole("textbox", { name: "New task title" });
  await createTask(page, "First task");
  await createTask(page, "Second task");
  const create = page.getByRole("button", { name: "Add task", exact: true });
  await input.fill("Header draft");

  const tasks = drawer.getByRole("listitem");
  const source = tasks.filter({ hasText: "Second task" });
  const target = tasks.filter({ hasText: "First task" });
  const sourceHandle = source.getByRole("button", { name: "Drag to reorder" });
  const end = await viewportCenter(target);
  await sourceHandle.hover();
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, {
    steps: 12,
  });

  await expect(source).toHaveAttribute("data-dragging", "true");
  await expect(tasks.first()).toContainText("First task");
  await expect(input).toBeDisabled();
  await expect(create).toBeDisabled();
  await expect(tasks).toHaveCount(2);

  await page.keyboard.press("Escape");
  await page.mouse.up();

  await expect(tasks.first()).toContainText("Second task");
  await expect(input).toBeEnabled();
  await expect(create).toBeEnabled();
  await expect(input).toHaveValue("Header draft");
  await input.press("Enter");
  await expect(tasks).toHaveCount(3);
});

for (const key of ["Space", "Enter"]) {
  test(`can reorder tasks with ${key} and the arrow keys`, async ({ page }) => {
    const drawer = await openTaskDrawer(page);
    const input = page.getByRole("textbox", { name: "New task title" });
    await createTask(page, "First task");
    await createTask(page, "Second task");

    const tasks = drawer.getByRole("listitem");
    const source = tasks.filter({ hasText: "Second task" });
    const dragHandle = source.getByRole("button", { name: "Drag to reorder" });
    await dragHandle.focus();
    await expect(dragHandle).toBeFocused();
    await page.keyboard.press(key);
    await expect(source).toHaveAttribute("data-dragging", "true");
    await page.keyboard.press("Shift+ArrowDown");
    await expect(tasks.first()).toContainText("First task");
    await page.keyboard.press(key);

    await expect(source).toHaveAttribute("data-dragging", "false");
    await expect(tasks.last()).toContainText("Second task");
    await expect(input).toBeEnabled();
  });
}

test("AC-1, AC-3, AC-5, AC-8: completes and reopens a task from the archive", async ({
  page,
}) => {
  await openTaskDrawer(page);
  const taskTitle = "Complete and reopen this task";
  await createTask(page, taskTitle);

  const completeCheckbox = page.getByRole("checkbox", {
    name: `Complete ${taskTitle}`,
  });
  await expect(completeCheckbox).toBeVisible();
  await completeCheckbox.click();
  await expect(completeCheckbox).toBeHidden();

  const archiveButton = page.getByRole("button", { name: /Completed Tasks/ });
  await expect(archiveButton).toHaveAttribute("aria-expanded", "false");
  await archiveButton.click();
  await expect(archiveButton).toHaveAttribute("aria-expanded", "true");

  const reopenCheckbox = page.getByRole("checkbox", {
    name: `Reopen ${taskTitle}`,
  });
  await expect(reopenCheckbox).toBeVisible();
  await reopenCheckbox.click();
  await expect(reopenCheckbox).toBeHidden();
  await expect(completeCheckbox).toBeVisible();
});

test("AC-9: keeps an active task visible when its coordinator write fails", async ({
  page,
}) => {
  await openTaskDrawer(page);
  const taskTitle = "Keep this task active";
  await createTask(page, taskTitle);

  const completeCheckbox = page.getByRole("checkbox", {
    name: `Complete ${taskTitle}`,
  });
  await expect(completeCheckbox).toBeVisible();
  await page.evaluate(() => {
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "tasks-storage") throw new Error("storage is full");
      originalSetItem.call(this, key, value);
    };
  });

  await completeCheckbox.click();

  await expect(
    page.getByText("Calendar changes were not saved: storage is full"),
  ).toBeVisible();
  await expect(completeCheckbox).toBeVisible();
  await expect(completeCheckbox).not.toBeChecked();
});
