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

const openTaskDrawer = async (page: Page, path = "/tasks") => {
  await page.goto(path);
  const drawer = page.getByRole("dialog", { name: "Tasks" });
  await expect(drawer).toBeVisible();
  return drawer;
};

const selectCategory = async (page: Page, category: string) => {
  await page.getByRole("tab", { name: category, exact: true }).click();
};

const taskInput = (page: Page) =>
  page.getByRole("textbox", { name: "New task title" });

const activeTaskList = (page: Page) =>
  page.getByRole("tabpanel").getByRole("list").first();

const addTask = async (page: Page, title: string) => {
  const input = taskInput(page);
  await input.fill(title);
  await input.press("Enter");
  await expect(
    activeTaskList(page).getByRole("listitem").filter({ hasText: title }),
  ).toBeVisible();
};

// Clear persisted tasks storage before each test to ensure isolation
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.removeItem("tasks-storage");
  });
});

test("legacy task routes open the shared drawer with all categories", async ({
  page,
}) => {
  for (const path of ["/tasks", "/my/tasks"]) {
    const drawer = await openTaskDrawer(page, path);
    const categories = drawer.getByRole("tablist", {
      name: "Task categories",
    });

    await expect(categories).toBeVisible();
    await expect(categories.getByRole("tab")).toHaveCount(5);
    await expect(taskInput(page)).toBeVisible();

    await drawer.getByRole("button", { name: "Close tasks" }).click();
    await expect(drawer).not.toBeVisible();
  }
});

test("can add a task to the selected category", async ({ page }) => {
  await openTaskDrawer(page);
  await selectCategory(page, "Urgent and Important");
  await addTask(page, "Task in the urgent category");

  await expect(
    page.getByRole("tab", { name: "Urgent and Important" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    activeTaskList(page).getByText("Task in the urgent category", {
      exact: true,
    }),
  ).toBeVisible();
});

test("can add multiple tasks to the selected category", async ({ page }) => {
  await openTaskDrawer(page);
  await selectCategory(page, "Uncategorised");
  await addTask(page, "First task");
  await addTask(page, "Second task");

  await expect(activeTaskList(page).getByRole("listitem")).toHaveCount(2);
});

test("can reorder tasks within the selected category with pointer drag", async ({
  page,
}) => {
  await openTaskDrawer(page);
  await selectCategory(page, "Uncategorised");
  await addTask(page, "First task");
  await addTask(page, "Second task");

  const tasks = activeTaskList(page).getByRole("listitem");
  const source = tasks.filter({ hasText: "Second task" });
  const target = tasks.filter({ hasText: "First task" });
  const dragHandle = source.getByRole("button", { name: "Drag to reorder" });

  await expect(tasks.first()).toContainText("Second task");
  await dragHandle.hover();
  const targetCenter = await viewportCenter(target);
  await page.mouse.down();
  await page.mouse.move(targetCenter.x, targetCenter.y, { steps: 12 });
  await page.mouse.up();

  await expect(tasks.first()).toContainText("First task");
});

test("home task action opens the drawer with its Tasks heading", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open tasks" }).click();

  const drawer = page.getByRole("dialog", { name: "Tasks" });
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByRole("heading", { name: "Tasks", exact: true }),
  ).toBeVisible();
});

test("task creation stays disabled during a pointer drag and resumes after cancel", async ({
  page,
}) => {
  await openTaskDrawer(page);
  await selectCategory(page, "Uncategorised");
  await addTask(page, "First task");
  await addTask(page, "Second task");

  const header = taskInput(page);
  const create = page.getByRole("button", { name: "Add task" });
  await header.fill("Header draft");

  const tasks = activeTaskList(page).getByRole("listitem");
  const source = tasks.filter({ hasText: "Second task" });
  const target = tasks.filter({ hasText: "First task" });
  const sourceHandle = source.getByRole("button", { name: "Drag to reorder" });
  await sourceHandle.hover();
  const end = await viewportCenter(target);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, {
    steps: 12,
  });

  await expect(source).toHaveAttribute("data-dragging", "true");
  await expect(tasks.first()).toContainText("First task");
  await expect(header).toBeDisabled();
  await expect(create).toBeDisabled();
  await expect(tasks).toHaveCount(2);

  await page.keyboard.press("Escape");
  await page.mouse.up();

  await expect(tasks.first()).toContainText("Second task");
  await expect(header).toBeEnabled();
  await expect(create).toBeEnabled();
  await expect(header).toHaveValue("Header draft");
  await header.press("Enter");
  await expect(tasks).toHaveCount(3);
});

for (const key of ["Space", "Enter"]) {
  test(`can reorder tasks with ${key} and the arrow keys`, async ({ page }) => {
    await openTaskDrawer(page);
    await selectCategory(page, "Uncategorised");
    await addTask(page, "First task");
    await addTask(page, "Second task");

    const header = taskInput(page);
    const tasks = activeTaskList(page).getByRole("listitem");
    const source = tasks.filter({ hasText: "Second task" });
    const dragHandle = source.getByRole("button", {
      name: "Drag to reorder",
    });
    await dragHandle.focus();
    await expect(dragHandle).toBeFocused();
    await page.keyboard.press(key);
    await expect(source).toHaveAttribute("data-dragging", "true");
    await page.keyboard.press("Shift+ArrowDown");
    await expect(tasks.first()).toContainText("First task");
    await page.keyboard.press(key);

    await expect(source).toHaveAttribute("data-dragging", "false");
    await expect(tasks.last()).toContainText("Second task");
    await expect(header).toBeEnabled();
  });
}

test("AC-1, AC-3, AC-5, AC-8: completes and reopens a task from the archive", async ({
  page,
}) => {
  await openTaskDrawer(page, "/my/tasks");
  await selectCategory(page, "Uncategorised");
  const taskTitle = "Complete and reopen this task";
  await addTask(page, taskTitle);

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

  const reopenCheckbox = page
    .getByRole("list", { name: "Uncategorised completed tasks" })
    .getByRole("checkbox", { name: `Reopen ${taskTitle}` });
  await expect(reopenCheckbox).toBeVisible();
  await reopenCheckbox.click();
  await expect(reopenCheckbox).toBeHidden();
  await expect(completeCheckbox).toBeVisible();
});

test("AC-9: keeps an active task visible when its coordinator write fails", async ({
  page,
}) => {
  await openTaskDrawer(page, "/my/tasks");
  await selectCategory(page, "Uncategorised");
  const taskTitle = "Keep this task active";
  await addTask(page, taskTitle);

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
  const archiveButton = page.getByRole("button", { name: /Completed Tasks/ });
  await expect(archiveButton).toHaveAttribute("aria-expanded", "false");
  await expect(archiveButton).toContainText("0");
});
