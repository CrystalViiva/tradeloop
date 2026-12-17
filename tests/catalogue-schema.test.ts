import { describe, expect, it } from "vitest";
import {
  supplierCatalogTermInput,
  supplierCatalogTermLabelInput,
  supplierProductCreateInput,
  supplierProductListQueryInput,
  supplierProductTransitionInput,
  supplierProductUpdateInput,
  marketplaceProductQueryInput,
} from "../src/modules/catalogue/schema";

const product = {
  categoryTermId: "00000000-0000-4000-8000-000000000001",
  name: "Dried beans",
  description: "Supplier-declared dried beans listing for wholesale buyers.",
  unitTermId: "00000000-0000-4000-8000-000000000002",
  minimumOrderQuantity: 5,
  priceAmount: "1250.25",
  currencyTermId: "00000000-0000-4000-8000-000000000003",
  pricingBasisTermId: "00000000-0000-4000-8000-000000000004",
  declaredAvailability: "Supplier reports availability this month; contact to reconfirm.",
};

describe("supplier catalogue validation", () => {
  it("accepts exact decimal price strings and positive integer quantities", () => {
    expect(supplierProductCreateInput.parse(product)).toEqual(product);
    expect(supplierProductCreateInput.safeParse({ ...product, priceAmount: "0" }).success).toBe(true);
    expect(supplierProductCreateInput.safeParse({ ...product, priceAmount: "0.1250" }).success).toBe(true);
  });

  it("rejects exponent, overflow, excess precision, negative prices and fractional MOQ", () => {
    for (const priceAmount of ["1e3", "10000000000000000", "1.12345", "-1", ".5"]) {
      expect(supplierProductCreateInput.safeParse({ ...product, priceAmount }).success).toBe(false);
    }
    expect(supplierProductCreateInput.safeParse({ ...product, minimumOrderQuantity: 0 }).success).toBe(false);
    expect(supplierProductCreateInput.safeParse({ ...product, minimumOrderQuantity: 1.5 }).success).toBe(false);
  });

  it("rejects client-supplied state, timestamp, and unknown fields", () => {
    expect(supplierProductCreateInput.safeParse({ ...product, status: "published" }).success).toBe(false);
    expect(supplierProductCreateInput.safeParse({ ...product, availabilityUpdatedAt: "2026-01-01" }).success).toBe(false);
    expect(supplierProductCreateInput.safeParse({ ...product, mediaUrl: "https://example.test/item.png" }).success).toBe(false);
    expect(supplierProductUpdateInput.safeParse({ ...product, expectedVersion: 1 }).success).toBe(true);
    expect(supplierProductUpdateInput.safeParse({ ...product, expectedVersion: 1, status: "archived" }).success).toBe(false);
    expect(supplierProductTransitionInput.safeParse({ expectedVersion: 1, status: "published" }).success).toBe(false);
  });

  it("uses managed terms and validates currency code shape", () => {
    expect(supplierCatalogTermInput.safeParse({ kind: "category", code: "FOOD_GRAINS", label: "Food grains" }).success).toBe(true);
    expect(supplierCatalogTermInput.safeParse({ kind: "currency", code: "NGN", label: "Naira" }).success).toBe(true);
    expect(supplierCatalogTermInput.safeParse({ kind: "currency", code: "Naira", label: "Naira" }).success).toBe(false);
    expect(supplierCatalogTermInput.safeParse({ kind: "unit", code: "KG", label: "Kilogram", conversionTo: 1000 }).success).toBe(false);
  });

  it("accepts only a bounded display label for safe pre-use term edits", () => {
    expect(supplierCatalogTermLabelInput.safeParse({ label: "Food grains" }).success).toBe(true);
    expect(supplierCatalogTermLabelInput.safeParse({ label: " " }).success).toBe(false);
    expect(supplierCatalogTermLabelInput.safeParse({ label: "Valid label", code: "CHANGED" }).success).toBe(false);
    expect(supplierCatalogTermLabelInput.safeParse({ label: "x".repeat(121) }).success).toBe(false);
  });

  it("bounds catalogue search, filters and pagination", () => {
    expect(supplierProductListQueryInput.parse({ limit: "20", offset: "40", status: "published", q: "beans" }))
      .toEqual({ limit: 20, offset: 40, status: "published", q: "beans" });
    expect(supplierProductListQueryInput.safeParse({ limit: "1000", offset: "0" }).success).toBe(false);
    expect(supplierProductListQueryInput.safeParse({ limit: "20", offset: "-1" }).success).toBe(false);
    expect(supplierProductListQueryInput.safeParse({ limit: "20", offset: "0", status: "active" }).success).toBe(false);
    expect(supplierProductListQueryInput.safeParse({ limit: "20", offset: "0", q: " " }).success).toBe(false);
  });

  it("validates and bounds public marketplace search without accepting unknown filters", () => {
    expect(marketplaceProductQueryInput.parse({ q: "  beans_10%  ", categoryId: product.categoryTermId, state: " Lagos ", lga: "Ikeja", page: "2", pageSize: "12" }))
      .toEqual({ q: "beans_10%", categoryId: product.categoryTermId, state: "Lagos", lga: "Ikeja", page: 2, pageSize: 12 });
    expect(marketplaceProductQueryInput.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(marketplaceProductQueryInput.safeParse({ page: "20001" }).success).toBe(false);
    expect(marketplaceProductQueryInput.safeParse({ pageSize: "51" }).success).toBe(false);
    expect(marketplaceProductQueryInput.safeParse({ state: "x".repeat(101) }).success).toBe(false);
    expect(marketplaceProductQueryInput.safeParse({ categoryId: "not-a-uuid" }).success).toBe(false);
    expect(marketplaceProductQueryInput.safeParse({ sort: "price" }).success).toBe(false);
  });
});
