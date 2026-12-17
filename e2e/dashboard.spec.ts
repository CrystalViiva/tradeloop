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
  await expect(page.getByRole("link", { name: "Review queue" })).toHaveCount(0);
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

test("dashboard shows failed business requests and can retry instead of showing an empty state", async ({ page }) => {
  const email = `dashboard.retry.${crypto.randomUUID()}@example.test`;
  let reads = 0;
  await page.route("**/api/businesses", async (route) => {
    if (route.request().method() === "GET" && reads++ === 0) {
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Temporary database error." }) });
      return;
    }
    await route.continue();
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Full name" }).fill("Dashboard Retry");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByLabel("Password").fill("playwright-dashboard-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Dashboard" })).toBeVisible();
  await page.getByRole("link", { name: "Businesses" }).click();
  await expect(page.getByRole("heading", { name: "Business profiles could not be loaded" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No business profiles yet" })).toHaveCount(0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No business profiles yet" })).toBeVisible();
});

test("operator review opens full details and refreshes the queue after a confirmed decision", async ({ page }) => {
  const id = "00000000-0000-4000-8000-000000000123";
  let status = "pending";
  const business = {
    id, name: "Review Demo Supplies", countryCode: "NG", category: "Wholesale produce",
    contactName: "Ada Nwosu", email: "ada@example.test", phone: "+2348012345678", state: "Lagos",
    cityLga: "Ikeja", address: "12 Market Road, Ikeja", registrationNumber: "RC123456",
    businessRole: "supplier", verificationStatus: "pending", submittedAt: "2026-12-16T10:00:00.000Z",
    reviewedAt: null, reviewedBy: null, rejectionReason: null, createdAt: "2026-12-15T10:00:00.000Z",
    updatedAt: "2026-12-16T10:00:00.000Z",
  };
  const events = [{ id: "event-1", fromStatus: "unsubmitted", toStatus: "pending", note: null,
    createdAt: "2026-12-16T10:00:00.000Z", actorId: "owner-1", actorName: "Ada Nwosu" }];

  await page.route(/\/api\/operator\/businesses$/, async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ json: { businesses: status === "pending" ? [{
        id, name: business.name, category: business.category, state: business.state,
        businessRole: business.businessRole, verificationStatus: status, submittedAt: business.submittedAt,
      }] : [] } });
    } else await route.continue();
  });
  await page.route(new RegExp(`/api/operator/businesses/${id}$`), async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({ json: { business: { ...business, verificationStatus: status,
      reviewedAt: status === "verified" ? "2026-12-17T10:00:00.000Z" : null,
      reviewedBy: status === "verified" ? "operator-1" : null }, events: status === "verified"
        ? [...events, { id: "event-2", fromStatus: "pending", toStatus: "verified", note: "Documents reviewed",
          createdAt: "2026-12-17T10:00:00.000Z", actorId: "operator-1", actorName: "TradeLoop Operator" }]
        : events } });
  });
  await page.route(new RegExp(`/api/operator/businesses/${id}/verification$`), async (route) => {
    if (route.request().method() === "POST") {
      status = "verified";
      await route.fulfill({ json: { business: { ...business, verificationStatus: status } } });
    } else await route.continue();
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Full name" }).fill("Review Operator");
  await page.getByRole("textbox", { name: "Email" }).fill(`operator.review.${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password").fill("playwright-dashboard-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Review" })).toBeVisible();
  await page.getByRole("link", { name: "Review queue" }).click();
  await page.getByRole("button", { name: "View application" }).click();
  await expect(page.getByRole("heading", { name: "Review Demo Supplies", level: 2 })).toBeVisible();
  await expect(page.getByText("RC123456")).toBeVisible();
  await expect(page.getByText("Ada Nwosu · No note")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reject application" })).toBeDisabled();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Verify application" }).click();
  await expect(page.getByText("Application marked verified.")).toBeVisible();
  await expect(page.getByText("TradeLoop Operator · Documents reviewed")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No profiles awaiting review" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Verify application" })).toHaveCount(0);
});
