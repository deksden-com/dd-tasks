import { expect, type Page, test } from "@playwright/test";

const PASSWORD = "correct-horse-battery-1";
const ARCHIVED_BANNER = "This project is archived. Tasks are read-only.";

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function fillCredentials(page: Page, email: string): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
}

async function register(page: Page, email: string): Promise<void> {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await fillCredentials(page, email);
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).not.toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Sign out", exact: true }),
  ).toBeVisible();
}

async function createFirstWorkspace(page: Page, name: string): Promise<void> {
  await expect(
    page.getByRole("heading", {
      name: "Create your first workspace",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Workspace name", { exact: true }).fill(name);
  await page
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(
    page.getByLabel("Active workspace", { exact: true }),
  ).toHaveValue(/.+/);
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test("SCN-002 core flow: auth, workspace, project, tasks, archive, isolation", async ({
  page,
  browser,
}) => {
  const run = uniqueSuffix();
  const email = `owner-${run}@example.test`;
  const otherEmail = `other-${run}@example.test`;
  const workspaceName = `Workspace ${run}`;
  const otherWorkspaceName = `Other workspace ${run}`;
  const projectName = `Project ${run}`;
  const firstTitle = `First task ${run}`;
  const editedTitle = `Edited task ${run}`;
  const secondTitle = `Second task ${run}`;
  const description = `Description for ${run}`;

  // Anonymous visitor on / is redirected to /login.
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "dd-tasks", exact: true }),
  ).toBeVisible();

  // Create account.
  await register(page, email);
  await expect(page.getByText(email, { exact: true })).toBeVisible();

  // Create workspace and project.
  await createFirstWorkspace(page, workspaceName);
  await page.getByLabel("Project name", { exact: true }).fill(projectName);
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await expect(
    page.getByLabel("Active project", { exact: true }),
  ).toBeVisible();

  const tasksList = page.getByRole("list", { name: "Tasks", exact: true });
  const addTask = page.getByRole("button", { name: "Add task", exact: true });
  const itemFor = (title: string) =>
    tasksList.getByRole("listitem").filter({ hasText: title });

  // Add a task with description, then a second task.
  await page.getByLabel("Task title", { exact: true }).fill(firstTitle);
  await page.getByLabel("Task description", { exact: true }).fill(description);
  await page.getByLabel("Task priority", { exact: true }).selectOption("high");
  await addTask.click();
  await expect(tasksList.getByText(firstTitle, { exact: true })).toBeVisible();
  await expect(tasksList.getByText(description, { exact: true })).toBeVisible();
  await expect(
    itemFor(firstTitle).getByText("Priority: High", { exact: true }),
  ).toBeVisible();

  // Second task uses the default priority (Medium).
  await page.getByLabel("Task title", { exact: true }).fill(secondTitle);
  await addTask.click();
  await expect(tasksList.getByText(secondTitle, { exact: true })).toBeVisible();
  await expect(
    itemFor(secondTitle).getByText("Priority: Medium", { exact: true }),
  ).toBeVisible();

  // Edit title and priority of the first task.
  await page
    .getByRole("button", { name: `Edit task ${firstTitle}`, exact: true })
    .click();
  await page.getByLabel("Edit title", { exact: true }).fill(editedTitle);
  await page.getByLabel("Edit priority", { exact: true }).selectOption("low");
  await page.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(tasksList.getByText(editedTitle, { exact: true })).toBeVisible();
  await expect(tasksList.getByText(firstTitle, { exact: true })).toHaveCount(0);
  await expect(
    itemFor(editedTitle).getByText("Priority: Low", { exact: true }),
  ).toBeVisible();
  await expect(
    itemFor(editedTitle).getByText("Priority: High", { exact: true }),
  ).toHaveCount(0);

  // Delete the second task.
  await page
    .getByRole("button", { name: `Delete task ${secondTitle}`, exact: true })
    .click();
  await expect(tasksList.getByText(secondTitle, { exact: true })).toHaveCount(
    0,
  );
  await expect(tasksList.getByRole("listitem")).toHaveCount(1);

  // Archive project: banner visible, mutations hidden.
  await page
    .getByRole("button", { name: "Archive project", exact: true })
    .click();
  await expect(page.getByText(ARCHIVED_BANNER, { exact: true })).toBeVisible();
  await expect(addTask).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: `Edit task ${editedTitle}`, exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: `Delete task ${editedTitle}`,
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(tasksList.getByText(editedTitle, { exact: true })).toBeVisible();
  await expect(
    itemFor(editedTitle).getByText("Priority: Low", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Task priority", { exact: true })).toHaveCount(
    0,
  );

  // Restore project: task creation available again.
  await page
    .getByRole("button", { name: "Restore project", exact: true })
    .click();
  await expect(addTask).toBeVisible();
  await expect(page.getByText(ARCHIVED_BANNER, { exact: true })).toHaveCount(0);

  // Mobile layout at 390x844 on / with a task: no horizontal overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(tasksList.getByText(editedTitle, { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Sign out -> /login.
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();

  // Sign in -> task listed.
  await fillCredentials(page, email);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login$/);
  await expect(tasksList.getByText(editedTitle, { exact: true })).toBeVisible();
  await expect(tasksList.getByText(description, { exact: true })).toBeVisible();

  // Second account in a fresh context does not see the first workspace.
  const otherContext = await browser.newContext();
  try {
    const otherPage = await otherContext.newPage();
    await register(otherPage, otherEmail);
    await createFirstWorkspace(otherPage, otherWorkspaceName);
    const activeWorkspace = otherPage.getByLabel("Active workspace", {
      exact: true,
    });
    await expect(activeWorkspace.locator("option")).toHaveText([
      otherWorkspaceName,
    ]);
    const optionLabels = await activeWorkspace
      .locator("option")
      .allTextContents();
    expect(optionLabels).not.toContain(workspaceName);
  } finally {
    await otherContext.close();
  }
});

test("SCN-002 mobile 390x844: /login has no horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
