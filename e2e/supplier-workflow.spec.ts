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

test("approved supplier creates, publishes and archives a catalogue listing", async ({ page }) => {
  const nonce = crypto.randomUUID();
  let product: Record<string, unknown> | null = null;
  const terms = [
    { id: "00000000-0000-4000-8000-0000000002b1", kind: "category", code: "GRAINS", label: "Grains" },
    { id: "00000000-0000-4000-8000-0000000002b2", kind: "unit", code: "BAG", label: "Bag" },
    { id: "00000000-0000-4000-8000-0000000002b3", kind: "currency", code: "NGN", label: "Nigerian naira" },
    { id: "00000000-0000-4000-8000-0000000002b4", kind: "pricing_basis", code: "STATED", label: "Supplier-stated basis" },
  ];
  const listing = (status: "draft" | "published" | "archived", version: number) => ({
    id: "00000000-0000-4000-8000-0000000002b5", businessId, categoryTermId: terms[0].id,
    name: "Dried beans", description: "Supplier-declared dried beans listing for wholesale buyers.",
    unitTermId: terms[1].id, minimumOrderQuantity: 5, priceAmount: "1250.00", currencyTermId: terms[2].id,
    pricingBasisTermId: terms[3].id, declaredAvailability: "Contact us to reconfirm current availability.",
    availabilityUpdatedAt: "2026-12-17T10:00:00.000Z", status, version, priceVersion: 1,
    category: terms[0], unit: terms[1], currency: terms[2], pricingBasis: terms[3],
    publishedAt: status === "published" || status === "archived" ? "2026-12-17T10:01:00.000Z" : null,
    archivedAt: status === "archived" ? "2026-12-17T10:02:00.000Z" : null,
  });

  await page.route("**/api/businesses", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({ json: { businesses: [{
      id: businessId, name: "Catalogue E2E Supplier", countryCode: "NG", category: "Wholesale food",
      contactName: "Test Owner", email: "supplier@example.test", phone: "+2348012345678", state: "Lagos",
      cityLga: "Ikeja", address: "Private address", registrationNumber: null, businessRole: "supplier",
      verificationStatus: "verified", membershipRole: "owner", submittedAt: "2026-12-17T09:00:00.000Z",
      reviewedAt: "2026-12-17T09:30:00.000Z", reviewedBy: "operator", rejectionReason: null,
      createdAt: "2026-12-17T09:00:00.000Z", updatedAt: "2026-12-17T09:30:00.000Z",
    }] } });
  });
  await page.route("**/api/operator/businesses", async (route) => route.fulfill({ status: 403, json: { error: "Operator access is required." } }));
  await page.route("**/api/operator/supplier-applications", async (route) => route.fulfill({ status: 403, json: { error: "Operator access is required." } }));
  await page.route(`**/api/businesses/${businessId}/supplier-application`, async (route) => route.fulfill({ json: {
    applications: [{
      id: applicationId, businessId, revision: 1, status: "approved",
      description: "An approved supplier serving Lagos wholesale buyers.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja"] }], requestedCategories: ["Packaged foods"],
      fulfilmentCapabilities: ["Scheduled delivery"], evidenceDeclarations: [],
      submittedAt: "2026-12-17T09:00:00.000Z", reviewedAt: "2026-12-17T09:30:00.000Z",
      reviewedBy: "operator", rejectionReason: null,
    }],
    profile: { businessId, description: "An approved supplier serving Lagos wholesale buyers.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja"] }], fulfilmentCapabilities: ["Scheduled delivery"],
      activatedAt: "2026-12-17T09:30:00.000Z", updatedAt: "2026-12-17T09:30:00.000Z" },
    events: [],
  } }));
  await page.route(`**/api/businesses/${businessId}/catalogue**`, async (route) => {
    if (new URL(route.request().url()).pathname !== `/api/businesses/${businessId}/catalogue`) return route.continue();
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      expect(body).toMatchObject({ name: "Dried beans", priceAmount: "1250.00", minimumOrderQuantity: 5 });
      product = listing("draft", 1);
      return route.fulfill({ status: 201, json: { product } });
    }
    return route.fulfill({ json: { products: product ? [product] : [], terms, total: product ? 1 : 0, limit: 20, offset: 0 } });
  });
  await page.route(`**/api/businesses/${businessId}/catalogue/${listing("draft", 1).id}/publish`, async (route) => {
    product = listing("published", 2);
    return route.fulfill({ json: { product } });
  });
  await page.route(`**/api/businesses/${businessId}/catalogue/${listing("draft", 1).id}/archive`, async (route) => {
    product = listing("archived", 3);
    return route.fulfill({ json: { product } });
  });
  const testIp = `198.51.100.${Math.floor(Math.random() * 254) + 1}`;
  await page.route("**/api/auth/sign-up/email", async (route) => route.continue({
    headers: { ...route.request().headers(), "x-forwarded-for": testIp },
  }));

  await page.goto("/");
  await page.getByRole("textbox", { name: "Full name" }).fill("Catalogue Owner");
  await page.getByRole("textbox", { name: "Email" }).fill(`catalogue.${nonce}@example.test`);
  await page.getByLabel("Password").fill("playwright-catalogue-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back, Catalogue" })).toBeVisible();
  await page.getByRole("link", { name: "Supplier workspace" }).click();

  await expect(page.getByRole("heading", { name: "Product listings", exact: true })).toBeVisible();
  await page.getByLabel("Product name").fill("Dried beans");
  await page.getByLabel("Operator-managed category").selectOption(terms[0].id);
  await page.getByLabel("Description").last().fill("Supplier-declared dried beans listing for wholesale buyers.");
  await page.getByLabel("Product unit").selectOption(terms[1].id);
  await page.getByLabel("Minimum order quantity").fill("5");
  await page.getByLabel("Indicative price amount").fill("1250.00");
  await page.getByLabel("Currency").selectOption(terms[2].id);
  await page.getByLabel("Pricing basis").selectOption(terms[3].id);
  await page.getByLabel("Supplier-declared availability").fill("Contact us to reconfirm current availability.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { name: "Dried beans" })).toBeVisible();
  await expect(page.getByText(/Indicative supplier pricing/)).toBeVisible();

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("published", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("archived", { exact: true })).toBeVisible();
});
