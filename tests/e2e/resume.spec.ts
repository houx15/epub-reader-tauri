import { test, expect } from "@playwright/test";

test("home screen renders with open-a-book button", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /open a book/i })
  ).toBeVisible();
});
