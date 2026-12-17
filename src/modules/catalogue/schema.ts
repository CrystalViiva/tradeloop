import { z } from "zod";

export const supplierCatalogTermKinds = ["category", "unit", "currency", "pricing_basis"] as const;
const termCode = z.string().trim().regex(/^[A-Z0-9][A-Z0-9_-]{0,39}$/);

export const supplierCatalogTermInput = z.object({
  kind: z.enum(supplierCatalogTermKinds),
  code: termCode,
  label: z.string().trim().min(1).max(120),
}).strict().superRefine((value, context) => {
  if (value.kind === "currency" && !/^[A-Z]{3}$/.test(value.code)) {
    context.addIssue({ code: "custom", path: ["code"], message: "Currency codes must use three uppercase letters." });
  }
});

export const supplierCatalogTermStatusInput = z.object({ active: z.boolean() }).strict();
export const supplierCatalogTermLabelInput = z.object({ label: z.string().trim().min(1).max(120) }).strict();

const decimalAmount = z.string().trim().regex(/^(?:0|[1-9]\d{0,15})(?:\.\d{1,4})?$/, "Enter a non-negative amount with up to four decimal places.");

export const supplierProductFieldsInput = z.object({
  categoryTermId: z.uuid(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(3000),
  unitTermId: z.uuid(),
  minimumOrderQuantity: z.number().int().positive().max(2_147_483_647),
  priceAmount: decimalAmount,
  currencyTermId: z.uuid(),
  pricingBasisTermId: z.uuid(),
  declaredAvailability: z.string().trim().min(2).max(500),
}).strict();

export const supplierProductCreateInput = supplierProductFieldsInput;
export const supplierProductUpdateInput = supplierProductFieldsInput.extend({ expectedVersion: z.number().int().positive() }).strict();
export const supplierProductTransitionInput = z.object({ expectedVersion: z.number().int().positive() }).strict();
export const supplierProductListQueryInput = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  status: z.enum(["draft", "published", "archived"]).optional(),
  q: z.string().trim().min(1).max(100).optional(),
}).strict();

export const marketplaceProductQueryInput = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  categoryId: z.uuid().optional(),
  state: z.string().trim().min(1).max(100).optional(),
  lga: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(20_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

export type MarketplaceProductQuery = z.infer<typeof marketplaceProductQueryInput>;

export type SupplierCatalogTermInput = z.infer<typeof supplierCatalogTermInput>;
export type SupplierProductFieldsInput = z.infer<typeof supplierProductFieldsInput>;
export type SupplierProductUpdateInput = z.infer<typeof supplierProductUpdateInput>;
export type SupplierProductListQuery = z.infer<typeof supplierProductListQueryInput>;
