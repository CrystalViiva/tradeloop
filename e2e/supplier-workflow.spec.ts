import { expect, test } from "@playwright/test";

const businessId = "00000000-0000-4000-8000-0000000002a1";
const applicationId = "00000000-0000-4000-8000-0000000002a2";

test("supplier applicant submits a locked application and responds to an operator request", async ({ page }) => {
  const nonce = crypto.randomUUID();
  let status: "empty" | "pending" | "action_required" = "empty";
  let revision = 0;
  const applicationRecord = () => ({
    id: applicationId, businessId, revision: Math.max(revision, 1), status: status === "empty" ? "pending" : status,
    description: "A wholesale supplier serving businesses in Lagos state.",
    serviceCoverage: [{ state: "Lagos", areas: ["Ikeja"] }], requestedCategories: ["Packaged foods"],
    fulfilmentCapabilities: ["Scheduled delivery"], evidenceDeclarations: [],
    submittedAt: "2026-12-17T10:00:00.000Z", reviewedAt: null, reviewedBy: null, rejectionReason: null,
  });

  await page.route("**/api/businesses", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({ json: { businesses: [{
      id: businessId, name: "E2E Supplier", countryCode: "NG", category: "Wholesale food", contactName: "Test Owner",
      email: "supplier@example.test", phone: "+2348012345678", state: "Lagos", cityLga: "Ikeja", address: "Private address",
      registrationNumber: null, businessRole: "supplier", verificationStatus: "verified", membershipRole: "owner",
      submittedAt: null, reviewedAt: null, reviewedBy: null, rejectionReason: null,
      createdAt: "2026-12-17T10:00:00.000Z", updatedAt: "2026-12-17T10:00:00.000Z",
    }] } });
  });
  await page.route("**/api/operator/businesses", async (route) => route.fulfill({ status: 403, json: { error: "Operator access is required." } }));
  await page.route(`**/api/businesses/${businessId}/supplier-application`, async (route) => {
    if (route.request().method() === "GET") {
      const applications = status === "empty" ? [] : [applicationRecord()];
      const events = status === "action_required" ? [{
        id: "request-event", applicationId, eventType: "information_requested", fromStatus: "pending",
        toStatus: "action_required", reason: "Please clarify your delivery schedule.", actorId: "operator", createdAt: "2026-12-17T11:00:00.000Z",
      }] : [];
      return route.fulfill({ json: { applications, profile: null, events } });
    }
    const payload = route.request().postDataJSON();
    expect(payload.description).toContain("wholesale supplier");
    if (status === "action_required") expect(payload.responseToRequest).toContain("Delivery runs");
    revision += 1;
    status = "pending";
    return route.fulfill({ status: 201, json: { application: applicationRecord() } });
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Full name" }).fill("Supplier Owner");
  await page.getByRole("textbox", { name: "Email" }).fill(`supplier.${nonce}@example.test`);
  await page.getByLabel("Password").fill("playwright-supplier-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Supplier" })).toBeVisible();
  await page.getByRole("link", { name: "Supplier workspace" }).click();

  await page.getByLabel("Business description").fill("A wholesale supplier serving businesses in Lagos state.");
  await page.getByLabel("States and LGAs served").fill("Lagos: Ikeja");
  await page.getByLabel("Product categories").fill("Packaged foods");
  await page.getByLabel("General fulfilment capabilities").fill("Scheduled delivery");
  await page.getByRole("button", { name: "Submit supplier application" }).click();
  await expect(page.getByRole("heading", { name: "Awaiting operator review" })).toBeVisible();
  await expect(page.getByText("This submission is locked while it is under review.")).toBeVisible();

  status = "action_required";
  await page.getByRole("button", { name: "Refresh application" }).click();
  await expect(page.getByRole("heading", { name: "Respond to operator request" })).toBeVisible();
  await expect(page.getByText("Please clarify your delivery schedule.", { exact: true })).toBeVisible();
  await page.getByLabel("Response to operator request").fill("Delivery runs Tuesdays and Fridays.");
  await page.getByRole("button", { name: "Submit corrected application" }).click();
  await expect(page.getByRole("heading", { name: "Awaiting operator review" })).toBeVisible();
  expect(revision).toBe(2);
});

test("operator can request changes with an auditable reason", async ({ page }) => {
  let status: "pending" | "action_required" = "pending";
  const application = () => ({
    id: applicationId, businessId, revision: 1, submittedAt: "2026-12-17T10:00:00.000Z",
    businessName: "Review Supplier", category: "Wholesale food", state: "Lagos", cityLga: "Ikeja", businessRole: "supplier",
  });
  await page.route("**/api/businesses", async (route) => route.fulfill({ json: { businesses: [] } }));
  await page.route("**/api/operator/businesses", async (route) => route.fulfill({ json: { businesses: [] } }));
  await page.route("**/api/operator/supplier-applications", async (route) => route.fulfill({
    json: { applications: status === "pending" ? [application()] : [] },
  }));
  await page.route(`**/api/operator/supplier-applications/${applicationId}`, async (route) => route.fulfill({ json: {
    application: {
      ...application(), status, description: "A supplier description for E2E review.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja"] }], requestedCategories: ["Packaged foods"],
      fulfilmentCapabilities: ["Scheduled delivery"], evidenceDeclarations: [], rejectionReason: null,
    },
    business: { name: "Review Supplier", category: "Wholesale food", contactName: "Supplier Contact", email: "private@example.test", phone: "+2348012345678", state: "Lagos", cityLga: "Ikeja", address: "Private address", registrationNumber: null, verificationStatus: "verified" },
    applicantName: "Supplier Owner", events: [],
  } }));
  await page.route(`**/api/operator/supplier-applications/${applicationId}/decision`, async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ decision: "request_information", reason: "Please clarify delivery coverage." });
    status = "action_required";
    return route.fulfill({ json: { application: { ...application(), status } } });
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Full name" }).fill("Review Operator");
  await page.getByRole("textbox", { name: "Email" }).fill(`operator.${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password").fill("playwright-operator-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Review" })).toBeVisible();
  await page.getByRole("link", { name: "Supplier workspace" }).click();
  await page.getByRole("button", { name: "View supplier application" }).click();
  await expect(page.getByRole("heading", { name: "Review Supplier", level: 2 })).toBeVisible();
  await page.getByLabel("Rejection reason or requested changes").fill("Please clarify delivery coverage.");
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Request changes" }).click();
  await expect(page.getByText("Additional information requested from the applicant.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No supplier applications awaiting review" })).toBeVisible();
});
