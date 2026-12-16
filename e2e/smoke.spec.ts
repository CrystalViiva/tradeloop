import { expect, test } from "@playwright/test";

test("registration page exposes accessible account controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Build your business account on TradeLoop." })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveAttribute("minlength", "12");
  await expect(page.locator("form").getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Sign in" })).toBeVisible();
});
