import { test, expect } from "@playwright/test";

test("home screen renders with open-a-book button", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /open a book/i })
  ).toBeVisible();
});

test("reader route shows a stable loading or content state", async ({ page }) => {
  await page.goto("/reader/test-book-id");
  await expect(
    page.getByText(/Loading|Failed to open book|Opening book/i),
  ).toBeVisible();
});
