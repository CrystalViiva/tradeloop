import { and, asc, count, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import {
  businesses,
  businessMemberships,
  supplierCatalogTerms,
  supplierCatalogTermEvents,
  supplierApplications,
  supplierProductEvents,
  supplierProductPriceVersions,
  supplierProducts,
  supplierProfiles,
  userRoles,
} from "@/db/schema";
import { requireOperator, requireSupplierBusinessAccess } from "@/modules/identity/authorization";
import { AppError } from "@/shared/errors";
import type { MarketplaceProductQuery, SupplierCatalogTermInput, SupplierProductFieldsInput, SupplierProductListQuery, SupplierProductUpdateInput } from "./schema";

type ProductRow = typeof supplierProducts.$inferSelect;
type ProductFields = SupplierProductFieldsInput;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Transaction;
const publicUnitTerm = alias(supplierCatalogTerms, "unit_term");
const publicCurrencyTerm = alias(supplierCatalogTerms, "currency_term");
const publicPricingBasisTerm = alias(supplierCatalogTerms, "pricing_basis_term");
const countUnitTerm = alias(supplierCatalogTerms, "unit_count");
const countCurrencyTerm = alias(supplierCatalogTerms, "currency_count");
const countPricingBasisTerm = alias(supplierCatalogTerms, "basis_count");

function productSnapshot(product: ProductRow) {
  return {
    id: product.id,
    businessId: product.businessId,
    categoryTermId: product.categoryTermId,
    name: product.name,
    description: product.description,
    unitTermId: product.unitTermId,
    minimumOrderQuantity: product.minimumOrderQuantity,
    priceAmount: product.priceAmount,
    currencyTermId: product.currencyTermId,
    pricingBasisTermId: product.pricingBasisTermId,
    declaredAvailability: product.declaredAvailability,
    availabilityUpdatedAt: product.availabilityUpdatedAt,
    status: product.status,
    version: product.version,
    priceVersion: product.priceVersion,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    publishedAt: product.publishedAt,
    archivedAt: product.archivedAt,
  };
}

async function validateTerms(executor: Executor, ids: string[], kinds: string[]) {
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length !== ids.length) throw new AppError(400, "Choose a distinct category, unit, currency and pricing basis.");
  const rows = await executor.select().from(supplierCatalogTerms)
    .where(inArray(supplierCatalogTerms.id, uniqueIds));
  const map = new Map(rows.map((row) => [row.id, row]));
  for (let index = 0; index < uniqueIds.length; index += 1) {
    const row = map.get(uniqueIds[index]);
    if (!row || !row.active || row.kind !== kinds[index]) {
      throw new AppError(400, `Select an active ${kinds[index].replaceAll("_", " ")} from the managed catalogue terms.`);
    }
  }
  return map;
}

async function hydrateProducts(rows: ProductRow[]) {
  const ids = [...new Set(rows.flatMap((row) => [row.categoryTermId, row.unitTermId, row.currencyTermId, row.pricingBasisTermId]))];
  const terms = ids.length ? await db.select({ id: supplierCatalogTerms.id, kind: supplierCatalogTerms.kind, code: supplierCatalogTerms.code, label: supplierCatalogTerms.label, active: supplierCatalogTerms.active })
    .from(supplierCatalogTerms).where(inArray(supplierCatalogTerms.id, ids)) : [];
  const byId = new Map(terms.map((term) => [term.id, term]));
  return rows.map((product) => ({
    ...product,
    category: byId.get(product.categoryTermId) ?? null,
    unit: byId.get(product.unitTermId) ?? null,
    currency: byId.get(product.currencyTermId) ?? null,
    pricingBasis: byId.get(product.pricingBasisTermId) ?? null,
  }));
}

export async function listSupplierCatalogTerms(actorId: string, businessId: string) {
  await requireSupplierBusinessAccess(actorId, businessId, "view");
  return db.select({ id: supplierCatalogTerms.id, kind: supplierCatalogTerms.kind, code: supplierCatalogTerms.code, label: supplierCatalogTerms.label })
    .from(supplierCatalogTerms).where(eq(supplierCatalogTerms.active, true))
    .orderBy(asc(supplierCatalogTerms.kind), asc(supplierCatalogTerms.label));
}

export async function listOperatorCatalogTerms(actorId: string, kind?: SupplierCatalogTermInput["kind"]) {
  await requireOperator(actorId);
  return db.select().from(supplierCatalogTerms)
    .where(kind ? eq(supplierCatalogTerms.kind, kind) : undefined)
    .orderBy(asc(supplierCatalogTerms.kind), asc(supplierCatalogTerms.label));
}

export async function createOperatorCatalogTerm(actorId: string, input: SupplierCatalogTermInput) {
  await requireOperator(actorId);
  try {
    return await db.transaction(async (tx) => {
      const [operator] = await tx.select({ id: userRoles.id }).from(userRoles)
        .where(and(eq(userRoles.userId, actorId), eq(userRoles.role, "operator"))).limit(1);
      if (!operator) throw new AppError(403, "Operator access is required.");
      const [term] = await tx.insert(supplierCatalogTerms).values({ ...input, createdBy: actorId }).returning();
      await tx.insert(supplierCatalogTermEvents).values({
        termId: term.id, actorId, eventType: "created", snapshot: term,
      });
      return term;
    });
  } catch (error) {
    const cause = typeof error === "object" && error !== null && "cause" in error ? error.cause : undefined;
    if ((typeof error === "object" && error !== null && "code" in error && error.code === "23505")
      || (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "23505")) {
      throw new AppError(409, "A term with this code already exists for this term type.");
    }
    throw error;
  }
}

export async function setOperatorCatalogTermActive(actorId: string, termId: string, active: boolean) {
  await requireOperator(actorId);
  return db.transaction(async (tx) => {
    const [operator] = await tx.select({ id: userRoles.id }).from(userRoles)
      .where(and(eq(userRoles.userId, actorId), eq(userRoles.role, "operator"))).limit(1);
    if (!operator) throw new AppError(403, "Operator access is required.");
    const [term] = await tx.select().from(supplierCatalogTerms)
      .where(eq(supplierCatalogTerms.id, termId)).for("update").limit(1);
    if (!term) throw new AppError(404, "Catalogue term not found.");
    if (term.active === active) return term;
    const [updated] = await tx.update(supplierCatalogTerms).set({ active, updatedAt: new Date() })
      .where(eq(supplierCatalogTerms.id, termId)).returning();
    await tx.insert(supplierCatalogTermEvents).values({
      termId, actorId, eventType: active ? "reactivated" : "deactivated", snapshot: updated,
    });
    return updated;
  });
}

export async function renameOperatorCatalogTerm(actorId: string, termId: string, label: string) {
  await requireOperator(actorId);
  return db.transaction(async (tx) => {
    const [operator] = await tx.select({ id: userRoles.id }).from(userRoles)
      .where(and(eq(userRoles.userId, actorId), eq(userRoles.role, "operator"))).limit(1);
    if (!operator) throw new AppError(403, "Operator access is required.");
    const [term] = await tx.select().from(supplierCatalogTerms)
      .where(eq(supplierCatalogTerms.id, termId)).for("update").limit(1);
    if (!term) throw new AppError(404, "Catalogue term not found.");
    if (term.label === label) return term;
    const [referencedProduct] = await tx.select({ id: supplierProducts.id }).from(supplierProducts).where(or(
      eq(supplierProducts.categoryTermId, termId), eq(supplierProducts.unitTermId, termId),
      eq(supplierProducts.currencyTermId, termId), eq(supplierProducts.pricingBasisTermId, termId),
    )).limit(1);
    if (referencedProduct) throw new AppError(409, "This term is in product history and cannot be renamed. Create a new term to preserve its meaning.");
    const [updated] = await tx.update(supplierCatalogTerms).set({ label, updatedAt: new Date() })
      .where(eq(supplierCatalogTerms.id, termId)).returning();
    await tx.insert(supplierCatalogTermEvents).values({
      termId, actorId, eventType: "renamed", snapshot: updated,
    });
    return updated;
  });
}

export async function getOperatorCatalogTermEvents(actorId: string, termId: string) {
  await requireOperator(actorId);
  const [term] = await db.select({ id: supplierCatalogTerms.id }).from(supplierCatalogTerms)
    .where(eq(supplierCatalogTerms.id, termId)).limit(1);
  if (!term) throw new AppError(404, "Catalogue term not found.");
  return db.select().from(supplierCatalogTermEvents)
    .where(eq(supplierCatalogTermEvents.termId, termId))
    .orderBy(asc(supplierCatalogTermEvents.createdAt), asc(supplierCatalogTermEvents.id));
}

async function assertManageAccess(actorId: string, businessId: string, tx?: Transaction) {
  await requireSupplierBusinessAccess(actorId, businessId, "manage_catalog");
  // Recheck the activation boundary and current membership inside write transactions.
  if (!tx) return;
  const [row] = await tx.select({
    businessRole: businesses.businessRole,
    verificationStatus: businesses.verificationStatus,
    membershipRole: businessMemberships.role,
    profileBusinessId: supplierProfiles.businessId,
  }).from(businesses)
    .innerJoin(businessMemberships, eq(businesses.id, businessMemberships.businessId))
    .leftJoin(supplierProfiles, eq(supplierProfiles.businessId, businesses.id))
    .where(and(eq(businesses.id, businessId), eq(businessMemberships.userId, actorId))).limit(1);
  if (!row) throw new AppError(404, "Supplier business not found.");
  if (row.membershipRole !== "owner" && row.membershipRole !== "admin") throw new AppError(403, "Business owner or admin access is required.");
  if (!row.profileBusinessId || row.verificationStatus !== "verified" || (row.businessRole !== "supplier" && row.businessRole !== "both")) {
    throw new AppError(403, "Only approved, active suppliers can manage catalogue listings.");
  }
}

async function assertActiveSupplier(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], businessId: string) {
  const [row] = await tx.select({ businessRole: businesses.businessRole, verificationStatus: businesses.verificationStatus, profile: supplierProfiles.businessId })
    .from(businesses).leftJoin(supplierProfiles, eq(supplierProfiles.businessId, businesses.id))
    .where(eq(businesses.id, businessId)).limit(1);
  if (!row || !row.profile || row.verificationStatus !== "verified" || (row.businessRole !== "supplier" && row.businessRole !== "both")) {
    throw new AppError(409, "Only approved, verified supplier businesses can publish catalogue listings.");
  }
}

export async function listSupplierProducts(actorId: string, businessId: string, options: SupplierProductListQuery) {
  await requireSupplierBusinessAccess(actorId, businessId, "view");
  const [profile] = await db.select({ businessId: supplierProfiles.businessId }).from(supplierProfiles)
    .where(eq(supplierProfiles.businessId, businessId)).limit(1);
  if (!profile) throw new AppError(404, "Supplier catalogue not found.");
  const filters = [eq(supplierProducts.businessId, businessId)];
  if (options.status) filters.push(eq(supplierProducts.status, options.status));
  if (options.q) {
    const escaped = options.q.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    const matchingCategories = await db.select({ id: supplierCatalogTerms.id }).from(supplierCatalogTerms)
      .where(and(eq(supplierCatalogTerms.kind, "category"), ilike(supplierCatalogTerms.label, pattern)));
    filters.push(or(
      ilike(supplierProducts.name, pattern),
      ilike(supplierProducts.description, pattern),
      matchingCategories.length ? inArray(supplierProducts.categoryTermId, matchingCategories.map((term) => term.id)) : sql`false`,
    )!);
  }
  const where = and(...filters);
  const [{ total }] = await db.select({ total: count() }).from(supplierProducts).where(where);
  const rows = await db.select().from(supplierProducts).where(where)
    .orderBy(asc(supplierProducts.name), asc(supplierProducts.id)).limit(options.limit).offset(options.offset);
  return { products: await hydrateProducts(rows), total, limit: options.limit, offset: options.offset };
}

export async function getSupplierProduct(actorId: string, businessId: string, productId: string) {
  await requireSupplierBusinessAccess(actorId, businessId, "view");
  const [profile] = await db.select({ businessId: supplierProfiles.businessId }).from(supplierProfiles)
    .where(eq(supplierProfiles.businessId, businessId)).limit(1);
  if (!profile) throw new AppError(404, "Supplier catalogue not found.");
  const [product] = await db.select().from(supplierProducts)
    .where(and(eq(supplierProducts.id, productId), eq(supplierProducts.businessId, businessId))).limit(1);
  if (!product) throw new AppError(404, "Product listing not found.");
  const [hydrated] = await hydrateProducts([product]);
  const events = await db.select().from(supplierProductEvents).where(eq(supplierProductEvents.productId, productId))
    .orderBy(asc(supplierProductEvents.createdAt), asc(supplierProductEvents.id));
  const prices = await db.select().from(supplierProductPriceVersions).where(eq(supplierProductPriceVersions.productId, productId))
    .orderBy(asc(supplierProductPriceVersions.version));
  return { product: hydrated, events, prices };
}

export async function createSupplierProduct(actorId: string, businessId: string, input: ProductFields) {
  await assertManageAccess(actorId, businessId);
  await validateTerms(db,
    [input.categoryTermId, input.unitTermId, input.currencyTermId, input.pricingBasisTermId],
    ["category", "unit", "currency", "pricing_basis"],
  );
  return db.transaction(async (tx) => {
    await assertManageAccess(actorId, businessId, tx);
    await assertActiveSupplier(tx, businessId);
    const now = new Date();
    const [product] = await tx.insert(supplierProducts).values({
      ...input, priceAmount: input.priceAmount, businessId, createdBy: actorId, updatedBy: actorId,
      availabilityUpdatedAt: now, updatedAt: now,
    }).returning();
    await tx.insert(supplierProductPriceVersions).values({
      productId: product.id, version: product.priceVersion, amount: product.priceAmount,
      currencyTermId: product.currencyTermId, pricingBasisTermId: product.pricingBasisTermId,
      recordedBy: actorId, recordedAt: now,
    });
    await tx.insert(supplierProductEvents).values({
      productId: product.id, businessId, actorId, eventType: "created", version: product.version,
      snapshot: productSnapshot(product), createdAt: now,
    });
    const [hydrated] = await hydrateProducts([product]);
    return hydrated;
  });
}

function changedAvailability(oldProduct: ProductRow, input: ProductFields) {
  return oldProduct.declaredAvailability !== input.declaredAvailability;
}

export async function updateSupplierProduct(actorId: string, businessId: string, productId: string, input: SupplierProductUpdateInput) {
  await assertManageAccess(actorId, businessId);
  await validateTerms(db,
    [input.categoryTermId, input.unitTermId, input.currencyTermId, input.pricingBasisTermId],
    ["category", "unit", "currency", "pricing_basis"],
  );
  return db.transaction(async (tx) => {
    await assertManageAccess(actorId, businessId, tx);
    await validateTerms(tx,
      [input.categoryTermId, input.unitTermId, input.currencyTermId, input.pricingBasisTermId],
      ["category", "unit", "currency", "pricing_basis"],
    );
    const [current] = await tx.select().from(supplierProducts)
      .where(and(eq(supplierProducts.id, productId), eq(supplierProducts.businessId, businessId)))
      .for("update").limit(1);
    if (!current) throw new AppError(404, "Product listing not found.");
    if (current.status === "archived") throw new AppError(409, "Archived listings cannot be edited.");
    if (input.expectedVersion !== current.version) throw new AppError(409, "This listing changed. Refresh it before saving.");
    const now = new Date();
    const priceChanged = current.priceAmount !== input.priceAmount
      || current.currencyTermId !== input.currencyTermId || current.pricingBasisTermId !== input.pricingBasisTermId;
    const [updated] = await tx.update(supplierProducts).set({
      categoryTermId: input.categoryTermId, name: input.name, description: input.description,
      unitTermId: input.unitTermId, minimumOrderQuantity: input.minimumOrderQuantity,
      priceAmount: input.priceAmount, currencyTermId: input.currencyTermId,
      pricingBasisTermId: input.pricingBasisTermId, declaredAvailability: input.declaredAvailability,
      availabilityUpdatedAt: changedAvailability(current, input)
        ? new Date(Math.max(now.getTime(), current.availabilityUpdatedAt.getTime() + 1))
        : current.availabilityUpdatedAt,
      version: current.version + 1, priceVersion: current.priceVersion + (priceChanged ? 1 : 0),
      updatedBy: actorId, updatedAt: now,
    }).where(and(
      eq(supplierProducts.id, productId), eq(supplierProducts.businessId, businessId),
      eq(supplierProducts.version, input.expectedVersion),
    )).returning();
    if (!updated) throw new AppError(409, "This listing changed. Refresh it before saving.");
    if (priceChanged) await tx.insert(supplierProductPriceVersions).values({
      productId, version: updated.priceVersion, amount: updated.priceAmount,
      currencyTermId: updated.currencyTermId, pricingBasisTermId: updated.pricingBasisTermId,
      recordedBy: actorId, recordedAt: now,
    });
    await tx.insert(supplierProductEvents).values({
      productId, businessId, actorId, eventType: "updated", version: updated.version,
      snapshot: productSnapshot(updated), createdAt: now,
    });
    const [hydrated] = await hydrateProducts([updated]);
    return hydrated;
  });
}

async function transitionProduct(actorId: string, businessId: string, productId: string, expectedVersion: number, action: "publish" | "archive") {
  await assertManageAccess(actorId, businessId);
  return db.transaction(async (tx) => {
    await assertManageAccess(actorId, businessId, tx);
    await assertActiveSupplier(tx, businessId);
    const [current] = await tx.select().from(supplierProducts)
      .where(and(eq(supplierProducts.id, productId), eq(supplierProducts.businessId, businessId)))
      .for("update").limit(1);
    if (!current) throw new AppError(404, "Product listing not found.");
    if (current.status === "archived") throw new AppError(409, "Archived listings cannot be changed.");
    if (current.version !== expectedVersion) throw new AppError(409, "This listing changed. Refresh it before continuing.");
    if (action === "publish") {
      if (current.status !== "draft") throw new AppError(409, "Only draft listings can be published.");
      await validateTerms(tx,
        [current.categoryTermId, current.unitTermId, current.currencyTermId, current.pricingBasisTermId],
        ["category", "unit", "currency", "pricing_basis"],
      );
    }
    const now = new Date();
    const status = action === "publish" ? "published" : "archived";
    const [updated] = await tx.update(supplierProducts).set({
      status, version: current.version + 1, updatedBy: actorId, updatedAt: now,
      ...(action === "publish" ? { publishedAt: now } : { archivedAt: now }),
    }).where(and(
      eq(supplierProducts.id, productId), eq(supplierProducts.businessId, businessId),
      eq(supplierProducts.version, expectedVersion),
    )).returning();
    if (!updated) throw new AppError(409, "This listing changed. Refresh it before continuing.");
    await tx.insert(supplierProductEvents).values({
      productId, businessId, actorId, eventType: action === "publish" ? "published" : "archived",
      version: updated.version, snapshot: productSnapshot(updated), createdAt: now,
    });
    const [hydrated] = await hydrateProducts([updated]);
    return hydrated;
  });
}

export async function publishSupplierProduct(actorId: string, businessId: string, productId: string, expectedVersion: number) {
  return transitionProduct(actorId, businessId, productId, expectedVersion, "publish");
}

export async function archiveSupplierProduct(actorId: string, businessId: string, productId: string, expectedVersion: number) {
  return transitionProduct(actorId, businessId, productId, expectedVersion, "archive");
}

/** Public catalogue projection for one approved supplier only; no drafts or private business data. */
export async function getPublicSupplierProducts(businessId: string) {
  const [eligible] = await db.select({ id: supplierProfiles.businessId, businessRole: businesses.businessRole })
    .from(supplierProfiles)
    .innerJoin(supplierApplications, eq(supplierProfiles.applicationId, supplierApplications.id))
    .innerJoin(businesses, eq(supplierProfiles.businessId, businesses.id))
    .where(and(
      eq(supplierProfiles.businessId, businessId),
      eq(supplierApplications.status, "approved"),
      eq(businesses.verificationStatus, "verified"),
    )).limit(1);
  if (!eligible || (eligible.businessRole !== "supplier" && eligible.businessRole !== "both")) {
    throw new AppError(404, "Supplier catalogue not found.");
  }
  const rows = await db.select().from(supplierProducts).where(and(
    eq(supplierProducts.businessId, businessId), eq(supplierProducts.status, "published"),
  )).orderBy(asc(supplierProducts.name));
  const hydrated = await hydrateProducts(rows);
  return hydrated.filter((product) => product.category?.active && product.unit?.active && product.currency?.active && product.pricingBasis?.active)
    .map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      category: product.category?.label,
      unit: product.unit?.label,
      minimumOrderQuantity: product.minimumOrderQuantity,
      indicativePrice: {
        amount: product.priceAmount,
        currency: product.currency?.code,
        pricingBasis: product.pricingBasis?.label,
        indicative: true,
      },
      declaredAvailability: product.declaredAvailability,
      availabilityUpdatedAt: product.availabilityUpdatedAt,
      publishedAt: product.publishedAt,
    }));
}

function publicMarketplaceFilters(options: MarketplaceProductQuery, productId?: string) {
  const filters = [
    eq(supplierProducts.status, "published" as const),
    eq(supplierApplications.status, "approved" as const),
    eq(businesses.verificationStatus, "verified" as const),
    inArray(businesses.businessRole, ["supplier", "both"] as const),
    eq(supplierCatalogTerms.active, true),
  ];
  if (productId) filters.push(eq(supplierProducts.id, productId));
  if (options.categoryId) filters.push(eq(supplierProducts.categoryTermId, options.categoryId));
  if (options.q) {
    const escaped = options.q.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    filters.push(or(
      ilike(supplierProducts.name, pattern),
      ilike(supplierProducts.description, pattern),
      ilike(businesses.name, pattern),
      ilike(supplierCatalogTerms.label, pattern),
    )!);
  }
  if (options.state) {
    filters.push(sql<boolean>`exists (
      select 1 from jsonb_array_elements(${supplierProfiles.serviceCoverage}) as coverage
      where lower(coverage->>'state') = lower(${options.state})
    )`);
  }
  if (options.lga) {
    filters.push(sql<boolean>`exists (
      select 1 from jsonb_array_elements(${supplierProfiles.serviceCoverage}) as coverage
      cross join lateral jsonb_array_elements_text(coalesce(coverage->'areas', '[]'::jsonb)) as area
      where lower(area) = lower(${options.lga})
        ${options.state ? sql`and lower(coverage->>'state') = lower(${options.state})` : sql``}
    )`);
  }
  return and(...filters);
}

function publicProductProjection(product: {
  id: string; businessId: string; businessName: string; name: string; description: string;
  category: string; unit: string; minimumOrderQuantity: number; priceAmount: string;
  currency: string; pricingBasis: string; declaredAvailability: string;
  availabilityUpdatedAt: Date; publishedAt: Date | null;
}) {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category,
    unit: product.unit,
    minimumOrderQuantity: product.minimumOrderQuantity,
    indicativePrice: {
      amount: product.priceAmount,
      currency: product.currency,
      pricingBasis: product.pricingBasis,
      indicative: true as const,
    },
    declaredAvailability: product.declaredAvailability,
    availabilityUpdatedAt: product.availabilityUpdatedAt,
    publishedAt: product.publishedAt,
    supplier: { businessId: product.businessId, businessName: product.businessName },
  };
}

/** Search only published listings with an active approved supplier and active public terms. */
export async function searchPublicMarketplaceProducts(options: MarketplaceProductQuery) {
  if (options.categoryId) {
    const [category] = await db.select({ id: supplierCatalogTerms.id }).from(supplierCatalogTerms)
      .where(and(
        eq(supplierCatalogTerms.id, options.categoryId),
        eq(supplierCatalogTerms.kind, "category"),
        eq(supplierCatalogTerms.active, true),
      )).limit(1);
    if (!category) throw new AppError(400, "Choose an active managed product category.");
  }
  const where = publicMarketplaceFilters(options);
  const base = db.select({
    id: supplierProducts.id,
    businessId: supplierProducts.businessId,
    businessName: businesses.name,
    name: supplierProducts.name,
    description: supplierProducts.description,
    category: supplierCatalogTerms.label,
    unit: publicUnitTerm.label,
    minimumOrderQuantity: supplierProducts.minimumOrderQuantity,
    priceAmount: supplierProducts.priceAmount,
    currency: publicCurrencyTerm.code,
    pricingBasis: publicPricingBasisTerm.label,
    declaredAvailability: supplierProducts.declaredAvailability,
    availabilityUpdatedAt: supplierProducts.availabilityUpdatedAt,
    publishedAt: supplierProducts.publishedAt,
  }).from(supplierProducts);
  const query = base
    .innerJoin(supplierProfiles, eq(supplierProducts.businessId, supplierProfiles.businessId))
    .innerJoin(supplierApplications, eq(supplierProfiles.applicationId, supplierApplications.id))
    .innerJoin(businesses, eq(supplierProducts.businessId, businesses.id))
    .innerJoin(supplierCatalogTerms, and(eq(supplierProducts.categoryTermId, supplierCatalogTerms.id), eq(supplierCatalogTerms.kind, "category")))
    .innerJoin(publicUnitTerm, and(eq(publicUnitTerm.id, supplierProducts.unitTermId), eq(publicUnitTerm.kind, "unit"), eq(publicUnitTerm.active, true)))
    .innerJoin(publicCurrencyTerm, and(eq(publicCurrencyTerm.id, supplierProducts.currencyTermId), eq(publicCurrencyTerm.kind, "currency"), eq(publicCurrencyTerm.active, true)))
    .innerJoin(publicPricingBasisTerm, and(eq(publicPricingBasisTerm.id, supplierProducts.pricingBasisTermId), eq(publicPricingBasisTerm.kind, "pricing_basis"), eq(publicPricingBasisTerm.active, true)))
    .where(where);
  const rows = await query.orderBy(asc(supplierProducts.name), asc(businesses.name), asc(supplierProducts.id))
    .limit(options.pageSize).offset((options.page - 1) * options.pageSize);
  const countRows = await db.select({ total: count() }).from(supplierProducts)
    .innerJoin(supplierProfiles, eq(supplierProducts.businessId, supplierProfiles.businessId))
    .innerJoin(supplierApplications, eq(supplierProfiles.applicationId, supplierApplications.id))
    .innerJoin(businesses, eq(supplierProducts.businessId, businesses.id))
    .innerJoin(supplierCatalogTerms, and(
      eq(supplierProducts.categoryTermId, supplierCatalogTerms.id), eq(supplierCatalogTerms.kind, "category"),
    ))
    .innerJoin(countUnitTerm, and(eq(countUnitTerm.id, supplierProducts.unitTermId), eq(countUnitTerm.kind, "unit"), eq(countUnitTerm.active, true)))
    .innerJoin(countCurrencyTerm, and(eq(countCurrencyTerm.id, supplierProducts.currencyTermId), eq(countCurrencyTerm.kind, "currency"), eq(countCurrencyTerm.active, true)))
    .innerJoin(countPricingBasisTerm, and(eq(countPricingBasisTerm.id, supplierProducts.pricingBasisTermId), eq(countPricingBasisTerm.kind, "pricing_basis"), eq(countPricingBasisTerm.active, true)))
    .where(where);
  const [{ total }] = countRows;
  return {
    products: rows.map(publicProductProjection),
    page: options.page,
    pageSize: options.pageSize,
    total,
    totalPages: Math.ceil(total / options.pageSize),
  };
}

export async function getPublicMarketplaceProduct(productId: string) {
  const options: MarketplaceProductQuery = { page: 1, pageSize: 1 };
  const where = publicMarketplaceFilters(options, productId);
  const [product] = await db.select({
    id: supplierProducts.id,
    businessId: supplierProducts.businessId,
    businessName: businesses.name,
    name: supplierProducts.name,
    description: supplierProducts.description,
    category: supplierCatalogTerms.label,
    unit: publicUnitTerm.label,
    minimumOrderQuantity: supplierProducts.minimumOrderQuantity,
    priceAmount: supplierProducts.priceAmount,
    currency: publicCurrencyTerm.code,
    pricingBasis: publicPricingBasisTerm.label,
    declaredAvailability: supplierProducts.declaredAvailability,
    availabilityUpdatedAt: supplierProducts.availabilityUpdatedAt,
    publishedAt: supplierProducts.publishedAt,
  }).from(supplierProducts)
    .innerJoin(supplierProfiles, eq(supplierProducts.businessId, supplierProfiles.businessId))
    .innerJoin(supplierApplications, eq(supplierProfiles.applicationId, supplierApplications.id))
    .innerJoin(businesses, eq(supplierProducts.businessId, businesses.id))
    .innerJoin(supplierCatalogTerms, and(eq(supplierProducts.categoryTermId, supplierCatalogTerms.id), eq(supplierCatalogTerms.kind, "category")))
    .innerJoin(publicUnitTerm, and(eq(publicUnitTerm.id, supplierProducts.unitTermId), eq(publicUnitTerm.kind, "unit"), eq(publicUnitTerm.active, true)))
    .innerJoin(publicCurrencyTerm, and(eq(publicCurrencyTerm.id, supplierProducts.currencyTermId), eq(publicCurrencyTerm.kind, "currency"), eq(publicCurrencyTerm.active, true)))
    .innerJoin(publicPricingBasisTerm, and(eq(publicPricingBasisTerm.id, supplierProducts.pricingBasisTermId), eq(publicPricingBasisTerm.kind, "pricing_basis"), eq(publicPricingBasisTerm.active, true)))
    .where(where).limit(1);
  if (!product) throw new AppError(404, "Product listing not found.");
  return publicProductProjection(product);
}

export async function listPublicMarketplaceCategories() {
  return db.select({ id: supplierCatalogTerms.id, label: supplierCatalogTerms.label })
    .from(supplierCatalogTerms)
    .where(and(eq(supplierCatalogTerms.kind, "category"), eq(supplierCatalogTerms.active, true)))
    .orderBy(asc(supplierCatalogTerms.label), asc(supplierCatalogTerms.id));
}
