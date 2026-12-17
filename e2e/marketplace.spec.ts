import { expect, test } from "@playwright/test";

test("protected business writes require authentication", async ({ request }) => {
  const response = await request.post("/api/businesses", { data: {} });
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toMatchObject({ error: "Sign in to continue." });
});

const productId = "00000000-0000-4000-8000-000000000201";
const businessId = "00000000-0000-4000-8000-000000000202";
const product = {
  id: productId,
  name: "Dried beans",
  description: "Supplier-declared dried beans listing for wholesale buyers.",
  category: "Grains and pulses",
  unit: "Bag",
  minimumOrderQuantity: 5,
  indicativePrice: { amount: "1250.0000", currency: "NGN", pricingBasis: "per bag", indicative: true },
  declaredAvailability: "Supplier reports availability this month; contact to reconfirm.",
  availabilityUpdatedAt: "2026-12-01T10:00:00.000Z",
  publishedAt: "2026-11-30T10:00:00.000Z",
  supplier: { businessId, businessName: "Lagos Grain Supply" },
};

test("buyer searches published supplier listings and opens allow-listed product details", async ({ page }) => {
  let query = new URLSearchParams();
  await page.route("**/api/marketplace/categories", (route) => route.fulfill({ json: { categories: [{ id: "00000000-0000-4000-8000-000000000203", label: "Grains and pulses" }] } }));
  await page.route("**/api/marketplace/products?**", (route) => {
    query = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: { products: [product], page: 1, pageSize: 12, total: 1, totalPages: 1 } });
  });
  await page.route(`**/api/marketplace/products/${productId}`, (route) => route.fulfill({
    json: { product, supplier: {
      businessName: "Lagos Grain Supply", description: "A verified local grain supplier.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja"] }], fulfilmentCapabilities: ["Scheduled delivery"],
      productCategories: ["Grains and pulses"], supplierStatus: "approved", contactOption: "TradeLoop-mediated",
    } },
  }));

  await page.goto("/marketplace");
  await expect(page.getByRole("heading", { name: "Find products from approved suppliers" })).toBeVisible();
  await page.getByRole("textbox", { name: "Search products or suppliers" }).fill("beans");
  await page.getByLabel("Category").selectOption("00000000-0000-4000-8000-000000000203");
  await page.getByRole("textbox", { name: "State" }).fill("Lagos");
  await page.getByRole("textbox", { name: "LGA or area" }).fill("Ikeja");
  await page.getByRole("textbox", { name: "LGA or area" }).press("Enter");
  await expect(page.getByRole("link", { name: "Dried beans" })).toBeVisible();
  await expect(page.getByText("Indicative price")).toBeVisible();
  await expect(page.getByText("Supplier-declared availability")).toBeVisible();
  await expect.poll(() => query.get("state")).toBe("Lagos");
  await expect.poll(() => query.get("lga")).toBe("Ikeja");
  await expect.poll(() => query.get("q")).toBe("beans");

  await page.getByRole("link", { name: "Dried beans" }).click();
  await expect(page.getByRole("heading", { name: "Dried beans" })).toBeVisible();
  await expect(page.getByText(/Tax, shipping, stock reservation and fulfilment are not implied/)).toBeVisible();
  await expect(page.getByText(/Direct personal contact details are not published here/)).toBeVisible();
});

test("buyer sees a real empty state when no published listings match", async ({ page }) => {
  await page.route("**/api/marketplace/categories", (route) => route.fulfill({ json: { categories: [] } }));
  await page.route("**/api/marketplace/products?**", (route) => route.fulfill({
    json: { products: [], page: 1, pageSize: 12, total: 0, totalPages: 0 },
  }));
  await page.goto("/marketplace");
  await expect(page.getByRole("heading", { name: "No listings match these filters" })).toBeVisible();
});

test("buyer can retry marketplace search after a service error", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/marketplace/categories", (route) => route.fulfill({ json: { categories: [] } }));
  await page.route("**/api/marketplace/products?**", (route) => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 503, json: { error: "Marketplace is temporarily unavailable." } });
    return route.fulfill({ json: { products: [product], page: 1, pageSize: 12, total: 1, totalPages: 1 } });
  });
  await page.goto("/marketplace");
  await expect(page.getByText("Marketplace is temporarily unavailable.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("link", { name: "Dried beans" })).toBeVisible();
});
