import { expect, test } from "@playwright/test";

test("registration page exposes accessible account controls", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set up your TradeLoop account" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByLabel("Password")).toHaveAttribute("minlength", "12");
  await expect(page.locator("form").getByRole("button", { name: "Create account" })).toBeVisible();
});
