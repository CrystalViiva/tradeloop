import { expect, test } from "@playwright/test";

test("dashboard reflects multiple business memberships and adapts navigation on mobile", async ({ page }, testInfo) => {
  const nonce = crypto.randomUUID();
  const email = `dashboard.${nonce}@example.test`;
  const password = "playwright-dashboard-password-2026";
  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto("/");

  await page.getByRole("textbox", { name: "Full name" }).fill("Dashboard Buyer");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No procurement activity yet" })).toBeVisible();

  await page.getByRole("link", { name: "Businesses" }).click();
  await page.getByLabel("Business name").fill("Dashboard Supplier");
  await page.getByLabel("Business category").fill("Wholesale produce");
  await page.getByLabel("Contact person's name").fill("Dashboard Buyer");
  await page.getByLabel("Business email").fill(`supplier.${nonce}@example.test`);
  await page.getByLabel("Business phone").fill("08012345678");
  await page.getByLabel("Business role").selectOption("supplier");
  await page.getByLabel("State").fill("Lagos");
  await page.getByLabel("City / LGA").fill("Ikeja");
  await page.getByLabel("Business address").fill("15 Test Street, Ikeja");
  await page.getByRole("button", { name: "Create business profile" }).click();
  await expect(page.locator(".selected-business-card h2")).toHaveText("Dashboard Supplier");

  const secondBusiness = await page.request.post("/api/businesses", { data: {
    name: "Dashboard Buyer Business",
    category: "Retail grocery",
    contactName: "Dashboard Buyer",
    email: `buyer.${nonce}@example.test`,
    phone: "08012345678",
    state: "Oyo",
    cityLga: "Ibadan North",
    address: "28 Test Avenue, Ibadan",
    businessRole: "buyer",
  } });
  expect(secondBusiness.status()).toBe(201);
  await page.reload();

  await expect(page.locator(".stat-grid .stat-value").first()).toHaveText("02");
  const businessPicker = page.getByRole("combobox", { name: "Selected business" });
  await expect(businessPicker).toBeVisible();
  await expect(businessPicker.locator("option")).toHaveCount(2);
  await businessPicker.selectOption({ label: "Dashboard Buyer Business" });
  await expect(page.locator(".selected-business-card h2")).toHaveText("Dashboard Buyer Business");
  await page.screenshot({ path: testInfo.outputPath("dashboard-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.getByRole("button", { name: "Open navigation" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => page.locator(".sidebar").evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("dashboard-mobile.png") });
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: "Account" }).click();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  await expect(page.locator(".sidebar")).toHaveCSS("position", "fixed");

  await page.locator(".topbar-signout").click();
  await expect(page.getByRole("heading", { name: "Build your business account on TradeLoop." })).toBeVisible();
  await page.getByRole("tab", { name: "Sign in" }).click();
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Dashboard" })).toBeVisible();
});
