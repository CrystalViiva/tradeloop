import { expect, test } from "@playwright/test";

test("operator workspace creates, edits, deactivates and reviews catalogue terms", async ({ page }) => {
  const nonce = crypto.randomUUID();
  const testIp = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
  const termId = "00000000-0000-4000-8000-000000000101";
  let terms: Array<{ id: string; kind: string; code: string; label: string; active: boolean; createdAt: string; updatedAt: string }> = [];
  const events: Array<{ id: string; eventType: string; snapshot: Record<string, unknown>; createdAt: string }> = [];

  await page.route("**/api/operator/businesses", (route) => route.fulfill({ json: { businesses: [] } }));
  await page.route("**/api/operator/supplier-applications", (route) => route.fulfill({ json: { applications: [] } }));
  await page.route("**/api/auth/sign-up/email", (route) => route.continue({
    headers: { ...route.request().headers(), "x-forwarded-for": testIp },
  }));
  await page.route("**/api/operator/catalogue/terms**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.searchParams.has("kind")) {
      return route.fulfill({ json: { terms: terms.filter((term) => term.kind === url.searchParams.get("kind")) } });
    }
    if (request.method() === "GET") return route.fulfill({ json: { events } });
    if (request.method() === "POST") {
      const body = request.postDataJSON() as { kind: string; code: string; label: string };
      const term = { id: termId, ...body, active: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      terms = [term]; events.push({ id: "event-created", eventType: "created", snapshot: term, createdAt: term.createdAt });
      return route.fulfill({ status: 201, json: { term } });
    }
    if (request.method() === "PUT") {
      const body = request.postDataJSON() as { label: string };
      terms = terms.map((term) => ({ ...term, label: body.label }));
      const term = terms[0]; events.push({ id: "event-renamed", eventType: "renamed", snapshot: term, createdAt: new Date().toISOString() });
      return route.fulfill({ json: { term } });
    }
    if (request.method() === "PATCH") {
      const body = request.postDataJSON() as { active: boolean };
      terms = terms.map((term) => ({ ...term, active: body.active }));
      const term = terms[0];
      events.push({ id: `event-${events.length}`, eventType: body.active ? "reactivated" : "deactivated", snapshot: term, createdAt: new Date().toISOString() });
      return route.fulfill({ json: { term } });
    }
    return route.fulfill({ status: 405, json: { error: "Method not allowed" } });
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Full name" }).fill("Catalogue Operator");
  await page.getByRole("textbox", { name: "Email" }).fill(`catalogue.operator.${nonce}@example.test`);
  await page.getByLabel("Password").fill("playwright-catalogue-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Catalogue" })).toBeVisible();
  await page.getByRole("link", { name: "Supplier workspace" }).click();
  await expect(page.getByRole("heading", { name: "Catalogue terms" })).toBeVisible();

  await page.getByLabel("Term code").fill("FOOD_GRAINS");
  await page.getByLabel("Display label").fill("Food grains");
  await page.getByRole("button", { name: "Add term" }).click();
  await expect(page.getByText("Food grains", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit label" }).click();
  await page.getByRole("textbox", { name: "Display label for FOOD_GRAINS" }).fill("Grains and pulses");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Grains and pulses", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText("inactive", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "History" }).click();
  await expect(page.getByText("renamed", { exact: true })).toBeVisible();
  await expect(page.getByText("deactivated", { exact: true })).toBeVisible();
});
