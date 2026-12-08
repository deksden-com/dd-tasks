import { expect, test } from "@playwright/test";

test("SCN-001 foundation loads SPA and confirms PostgreSQL health", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "dd-tasks", exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId("health-status")).toHaveText("connected");
});
