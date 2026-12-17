import { relations, sql } from "drizzle-orm";
import { marketDefaults } from "@/shared/env";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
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
