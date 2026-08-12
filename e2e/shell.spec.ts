import { expect, test } from "@playwright/test";

test("zeigt die Drive-Verbindung und mobile App-Navigation", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Mach aus Aufschieben eine Sidequest." })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mit Google Drive verbinden/ })).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#3e2b77");
});
