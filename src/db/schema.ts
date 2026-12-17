import { relations, sql } from "drizzle-orm";
import { marketDefaults } from "@/shared/env";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const platformRoleEnum = pgEnum("platform_role", ["operator"]);
export const operatorRoleActionEnum = pgEnum("operator_role_action", ["granted", "revoked"]);
export const businessRoleEnum = pgEnum("business_role", ["buyer", "supplier", "both"]);
export const membershipRoleEnum = pgEnum("membership_role", ["owner", "admin", "member"]);
export const verificationStatusEnum = pgEnum("verification_status", ["unsubmitted", "pending", "verified", "rejected"]);
export const supplierApplicationStatusEnum = pgEnum("supplier_application_status", ["pending", "action_required", "approved", "rejected"]);
export const supplierApplicationEventTypeEnum = pgEnum("supplier_application_event_type", ["submitted", "resubmitted", "information_requested", "approved", "rejected", "profile_updated"]);
export const supplierCatalogTermKindEnum = pgEnum("supplier_catalog_term_kind", ["category", "unit", "currency", "pricing_basis"]);
export const supplierCatalogTermEventTypeEnum = pgEnum("supplier_catalog_term_event_type", ["created", "renamed", "deactivated", "reactivated"]);
export const supplierProductStatusEnum = pgEnum("supplier_product_status", ["draft", "published", "archived"]);
export const supplierProductEventTypeEnum = pgEnum("supplier_product_event_type", ["created", "updated", "published", "archived"]);

export type SupplierServiceArea = { state: string; areas: string[] };
export type SupplierEvidenceDeclaration = { type: string; description: string };

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (table) => [index("session_user_id_idx").on(table.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("account_user_id_idx").on(table.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (table) => [index("verification_identifier_idx").on(table.identifier)]);

export const userRoles = pgTable("user_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: platformRoleEnum("role").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("user_roles_user_role_uidx").on(table.userId, table.role), index("user_roles_user_id_idx").on(table.userId)]);

export const operatorRoleEvents = pgTable("operator_role_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  targetUserId: text("target_user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "restrict" }),
  actorLabel: text("actor_label").notNull(),
  action: operatorRoleActionEnum("action").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("operator_role_events_target_user_id_idx").on(table.targetUserId),
  check("operator_role_actor_label_length", sql`char_length(trim(${table.actorLabel})) BETWEEN 1 AND 200`),
]);

export const businesses = pgTable("businesses", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  countryCode: text("country_code").notNull().default(marketDefaults.country),
  category: text("category").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  state: text("state").notNull(),
  cityLga: text("city_lga").notNull(),
  address: text("address").notNull(),
  registrationNumber: text("registration_number"),
  businessRole: businessRoleEnum("business_role").notNull(),
  verificationStatus: verificationStatusEnum("verification_status").notNull().default("unsubmitted"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "set null" }),
  rejectionReason: text("rejection_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("businesses_verification_status_idx").on(table.verificationStatus),
  check("business_verification_fields_consistent", sql`(
    ${table.verificationStatus} = 'unsubmitted' AND ${table.submittedAt} IS NULL AND ${table.reviewedAt} IS NULL AND ${table.reviewedBy} IS NULL AND ${table.rejectionReason} IS NULL
  ) OR (
    ${table.verificationStatus} = 'pending' AND ${table.submittedAt} IS NOT NULL AND ${table.reviewedAt} IS NULL AND ${table.reviewedBy} IS NULL AND ${table.rejectionReason} IS NULL
  ) OR (
    ${table.verificationStatus} = 'verified' AND ${table.submittedAt} IS NOT NULL AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedBy} IS NOT NULL AND ${table.rejectionReason} IS NULL
  ) OR (
    ${table.verificationStatus} = 'rejected' AND ${table.submittedAt} IS NOT NULL AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedBy} IS NOT NULL AND ${table.rejectionReason} IS NOT NULL AND char_length(trim(${table.rejectionReason})) >= 5
  )`),
]);

export const businessMemberships = pgTable("business_memberships", {
  id: uuid("id").defaultRandom().primaryKey(),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: membershipRoleEnum("role").notNull().default("member"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("business_memberships_business_user_uidx").on(table.businessId, table.userId), index("business_memberships_user_id_idx").on(table.userId)]);

export const verificationEvents = pgTable("verification_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  fromStatus: verificationStatusEnum("from_status").notNull(),
  toStatus: verificationStatusEnum("to_status").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("verification_events_business_id_idx").on(table.businessId),
  check("verification_event_transition_valid", sql`(
    (${table.fromStatus} IN ('unsubmitted', 'rejected') AND ${table.toStatus} = 'pending') OR
    (${table.fromStatus} = 'pending' AND ${table.toStatus} IN ('verified', 'rejected'))
  )`),
  check("verification_rejection_note_required", sql`${table.toStatus} <> 'rejected' OR (${table.note} IS NOT NULL AND char_length(trim(${table.note})) >= 5)`),
]);

export const supplierApplications = pgTable("supplier_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  revision: integer("revision").notNull(),
  previousApplicationId: uuid("previous_application_id").references((): AnyPgColumn => supplierApplications.id, { onDelete: "restrict" }),
  submittedBy: text("submitted_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  status: supplierApplicationStatusEnum("status").notNull().default("pending"),
  description: text("description").notNull(),
  serviceCoverage: jsonb("service_coverage").$type<SupplierServiceArea[]>().notNull(),
  requestedCategories: text("requested_categories").array().notNull(),
  fulfilmentCapabilities: text("fulfilment_capabilities").array().notNull(),
  evidenceDeclarations: jsonb("evidence_declarations").$type<SupplierEvidenceDeclaration[]>().notNull().default([]),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: text("reviewed_by").references(() => user.id, { onDelete: "restrict" }),
  rejectionReason: text("rejection_reason"),
}, (table) => [
  uniqueIndex("supplier_applications_business_revision_uidx").on(table.businessId, table.revision),
  uniqueIndex("supplier_applications_previous_uidx").on(table.previousApplicationId),
  uniqueIndex("supplier_applications_one_pending_per_business_uidx").on(table.businessId).where(sql`${table.status} = 'pending'`),
  index("supplier_applications_status_submitted_idx").on(table.status, table.submittedAt),
  check("supplier_application_revision_positive", sql`${table.revision} > 0`),
  check("supplier_application_fields_consistent", sql`(
    ${table.status} = 'pending' AND ${table.reviewedAt} IS NULL AND ${table.reviewedBy} IS NULL AND ${table.rejectionReason} IS NULL
  ) OR (
    ${table.status}::text = 'action_required' AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedBy} IS NOT NULL AND ${table.rejectionReason} IS NULL
  ) OR (
    ${table.status} = 'approved' AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedBy} IS NOT NULL AND ${table.rejectionReason} IS NULL
  ) OR (
    ${table.status} = 'rejected' AND ${table.reviewedAt} IS NOT NULL AND ${table.reviewedBy} IS NOT NULL AND ${table.rejectionReason} IS NOT NULL AND char_length(trim(${table.rejectionReason})) >= 5
  )`),
]);

export const supplierProfiles = pgTable("supplier_profiles", {
  businessId: uuid("business_id").primaryKey().references(() => businesses.id, { onDelete: "restrict" }),
  applicationId: uuid("application_id").notNull().unique().references(() => supplierApplications.id, { onDelete: "restrict" }),
  description: text("description").notNull(),
  serviceCoverage: jsonb("service_coverage").$type<SupplierServiceArea[]>().notNull(),
  fulfilmentCapabilities: text("fulfilment_capabilities").array().notNull(),
  activatedAt: timestamp("activated_at", { withTimezone: true }).notNull().defaultNow(),
  activatedBy: text("activated_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const supplierApplicationEvents = pgTable("supplier_application_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  applicationId: uuid("application_id").notNull().references(() => supplierApplications.id, { onDelete: "restrict" }),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  eventType: supplierApplicationEventTypeEnum("event_type").notNull(),
  fromStatus: supplierApplicationStatusEnum("from_status"),
  toStatus: supplierApplicationStatusEnum("to_status").notNull(),
  reason: text("reason"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("supplier_application_events_application_created_idx").on(table.applicationId, table.createdAt),
  index("supplier_application_events_business_created_idx").on(table.businessId, table.createdAt),
  check("supplier_application_rejection_reason_required", sql`${table.eventType} NOT IN ('rejected', 'information_requested') OR (${table.reason} IS NOT NULL AND char_length(trim(${table.reason})) >= 5)`),
]);

/** Operator-managed vocabulary. Commercial choices remain configurable until separately decided. */
export const supplierCatalogTerms = pgTable("supplier_catalog_terms", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: supplierCatalogTermKindEnum("kind").notNull(),
  code: text("code").notNull(),
  label: text("label").notNull(),
  active: boolean("active").notNull().default(true),
  createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("supplier_catalog_terms_kind_code_uidx").on(table.kind, table.code),
  index("supplier_catalog_terms_kind_active_idx").on(table.kind, table.active, table.label),
  check("supplier_catalog_term_code_format", sql`${table.code} ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'`),
  check("supplier_catalog_term_label_length", sql`char_length(trim(${table.label})) BETWEEN 1 AND 120`),
]);

export const supplierCatalogTermEvents = pgTable("supplier_catalog_term_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  termId: uuid("term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  eventType: supplierCatalogTermEventTypeEnum("event_type").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("supplier_catalog_term_events_term_created_idx").on(table.termId, table.createdAt)]);

export const supplierProducts = pgTable("supplier_products", {
  id: uuid("id").defaultRandom().primaryKey(),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  categoryTermId: uuid("category_term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  description: text("description").notNull(),
  unitTermId: uuid("unit_term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  minimumOrderQuantity: integer("minimum_order_quantity").notNull(),
  priceAmount: numeric("price_amount", { precision: 20, scale: 4, mode: "string" }).notNull(),
  currencyTermId: uuid("currency_term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  pricingBasisTermId: uuid("pricing_basis_term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  declaredAvailability: text("declared_availability").notNull(),
  availabilityUpdatedAt: timestamp("availability_updated_at", { withTimezone: true }).notNull().defaultNow(),
  status: supplierProductStatusEnum("status").notNull().default("draft"),
  version: integer("version").notNull().default(1),
  priceVersion: integer("price_version").notNull().default(1),
  createdBy: text("created_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  updatedBy: text("updated_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
}, (table) => [
  index("supplier_products_business_status_updated_idx").on(table.businessId, table.status, table.updatedAt),
  index("supplier_products_public_category_name_idx").on(table.status, table.categoryTermId, table.name),
  check("supplier_product_name_length", sql`char_length(trim(${table.name})) BETWEEN 2 AND 160`),
  check("supplier_product_description_length", sql`char_length(trim(${table.description})) BETWEEN 10 AND 3000`),
  check("supplier_product_moq_positive", sql`${table.minimumOrderQuantity} > 0`),
  check("supplier_product_price_nonnegative", sql`${table.priceAmount} >= 0`),
  check("supplier_product_declared_availability_length", sql`char_length(trim(${table.declaredAvailability})) BETWEEN 2 AND 500`),
  check("supplier_product_version_positive", sql`${table.version} > 0 AND ${table.priceVersion} > 0`),
  check("supplier_product_lifecycle_fields", sql`(
    (${table.status} = 'draft' AND ${table.archivedAt} IS NULL) OR
    (${table.status} = 'published' AND ${table.publishedAt} IS NOT NULL AND ${table.archivedAt} IS NULL) OR
    (${table.status} = 'archived' AND ${table.archivedAt} IS NOT NULL)
  )`),
]);

export const supplierProductPriceVersions = pgTable("supplier_product_price_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: uuid("product_id").notNull().references(() => supplierProducts.id, { onDelete: "restrict" }),
  version: integer("version").notNull(),
  amount: numeric("amount", { precision: 20, scale: 4, mode: "string" }).notNull(),
  currencyTermId: uuid("currency_term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  pricingBasisTermId: uuid("pricing_basis_term_id").notNull().references(() => supplierCatalogTerms.id, { onDelete: "restrict" }),
  recordedBy: text("recorded_by").notNull().references(() => user.id, { onDelete: "restrict" }),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("supplier_product_price_versions_product_version_uidx").on(table.productId, table.version),
  check("supplier_product_price_amount_nonnegative", sql`${table.amount} >= 0`),
  check("supplier_product_price_version_positive", sql`${table.version} > 0`),
]);

export const supplierProductEvents = pgTable("supplier_product_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  productId: uuid("product_id").notNull().references(() => supplierProducts.id, { onDelete: "restrict" }),
  businessId: uuid("business_id").notNull().references(() => businesses.id, { onDelete: "restrict" }),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  eventType: supplierProductEventTypeEnum("event_type").notNull(),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("supplier_product_events_product_created_idx").on(table.productId, table.createdAt),
  index("supplier_product_events_business_created_idx").on(table.businessId, table.createdAt),
]);

export const businessRelations = relations(businesses, ({ many, one }) => ({
  memberships: many(businessMemberships),
  reviewer: one(user, { fields: [businesses.reviewedBy], references: [user.id] }),
  verificationEvents: many(verificationEvents),
}));

export const membershipRelations = relations(businessMemberships, ({ one }) => ({
  business: one(businesses, { fields: [businessMemberships.businessId], references: [businesses.id] }),
  member: one(user, { fields: [businessMemberships.userId], references: [user.id] }),
}));

export const supplierApplicationRelations = relations(supplierApplications, ({ many, one }) => ({
  business: one(businesses, { fields: [supplierApplications.businessId], references: [businesses.id] }),
  events: many(supplierApplicationEvents),
  previous: one(supplierApplications, { fields: [supplierApplications.previousApplicationId], references: [supplierApplications.id] }),
}));

export const supplierProfileRelations = relations(supplierProfiles, ({ one }) => ({
  business: one(businesses, { fields: [supplierProfiles.businessId], references: [businesses.id] }),
  application: one(supplierApplications, { fields: [supplierProfiles.applicationId], references: [supplierApplications.id] }),
}));
