import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  businesses,
  businessMemberships,
  supplierApplications,
  supplierApplicationEvents,
  supplierProfiles,
  user,
  userRoles,
} from "@/db/schema";
import type { SupplierApplicationInput, SupplierProfileUpdateInput } from "./schema";
import { AppError } from "@/shared/errors";

async function requireEligibleBusinessMember(
  executor: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: string,
  businessId: string,
  allowMember = false,
) {
  const [row] = await executor.select({
    businessRole: businesses.businessRole,
    verificationStatus: businesses.verificationStatus,
    membershipRole: businessMemberships.role,
  }).from(businesses).innerJoin(businessMemberships, eq(businesses.id, businessMemberships.businessId))
    .where(and(eq(businesses.id, businessId), eq(businessMemberships.userId, userId))).limit(1);
  if (!row) throw new AppError(404, "Business not found.");
  if (!allowMember && row.membershipRole !== "owner" && row.membershipRole !== "admin") {
    throw new AppError(403, "Business owner or admin access is required.");
  }
  if (row.businessRole !== "supplier" && row.businessRole !== "both") {
    throw new AppError(409, "This business needs supplier or dual-role capability before it can apply.");
  }
  if (row.verificationStatus !== "verified") {
    throw new AppError(409, "Complete business verification before applying for supplier approval.");
  }
  return row;
}

function applicationSnapshot(input: SupplierApplicationInput) {
  return {
    description: input.description,
    serviceCoverage: input.serviceCoverage,
    requestedCategories: input.requestedCategories,
    fulfilmentCapabilities: input.fulfilmentCapabilities,
    evidenceDeclarations: input.evidenceDeclarations,
  };
}

async function recordEvent(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  values: typeof supplierApplicationEvents.$inferInsert,
) {
  await tx.insert(supplierApplicationEvents).values(values);
}

export async function getMySupplierApplication(userId: string, businessId: string) {
  await requireEligibleBusinessMember(db, userId, businessId);
  const applications = await db.select().from(supplierApplications)
    .where(eq(supplierApplications.businessId, businessId))
    .orderBy(desc(supplierApplications.revision));
  const profile = await db.select().from(supplierProfiles).where(eq(supplierProfiles.businessId, businessId)).limit(1);
  const events = applications.length ? await db.select({
    id: supplierApplicationEvents.id,
    applicationId: supplierApplicationEvents.applicationId,
    eventType: supplierApplicationEvents.eventType,
    fromStatus: supplierApplicationEvents.fromStatus,
    toStatus: supplierApplicationEvents.toStatus,
    reason: supplierApplicationEvents.reason,
    details: supplierApplicationEvents.details,
    actorId: supplierApplicationEvents.actorId,
    createdAt: supplierApplicationEvents.createdAt,
  }).from(supplierApplicationEvents)
    .where(eq(supplierApplicationEvents.businessId, businessId))
    .orderBy(asc(supplierApplicationEvents.createdAt), asc(supplierApplicationEvents.id)) : [];
  return { applications, profile: profile[0] ?? null, events };
}

export async function submitSupplierApplication(userId: string, businessId: string, input: SupplierApplicationInput) {
  return db.transaction(async (tx) => {
    await requireEligibleBusinessMember(tx, userId, businessId);
    const [business] = await tx.select({ id: businesses.id }).from(businesses)
      .where(eq(businesses.id, businessId)).for("update").limit(1);
    if (!business) throw new AppError(404, "Business not found.");
    const [latest] = await tx.select().from(supplierApplications)
      .where(eq(supplierApplications.businessId, businessId))
      .orderBy(desc(supplierApplications.revision)).limit(1);
    if (latest?.status === "pending") throw new AppError(409, "This supplier application is already under review.");
    if (latest?.status === "approved") throw new AppError(409, "This business is already an approved supplier.");
    if (latest?.status === "action_required" && (input.responseToRequest?.trim().length ?? 0) < 5) {
      throw new AppError(400, "Respond to the operator's request before resubmitting this application.");
    }

    const revision = (latest?.revision ?? 0) + 1;
    const { responseToRequest, ...applicationInput } = input;
    const snapshot = applicationSnapshot(applicationInput);
    const [application] = await tx.insert(supplierApplications).values({
      businessId,
      revision,
      previousApplicationId: latest?.id ?? null,
      submittedBy: userId,
      status: "pending",
      ...snapshot,
    }).returning();
    await recordEvent(tx, {
      applicationId: application.id,
      businessId,
      actorId: userId,
      eventType: latest ? "resubmitted" : "submitted",
      fromStatus: latest?.status ?? null,
      toStatus: "pending",
      details: { ...snapshot, ...(responseToRequest ? { responseToRequest } : {}) },
    });
    return application;
  });
}

export async function listPendingSupplierApplications(operatorId: string) {
  const [operator] = await db.select({ id: userRoles.id }).from(userRoles)
    .where(and(eq(userRoles.userId, operatorId), eq(userRoles.role, "operator"))).limit(1);
  if (!operator) throw new AppError(403, "Operator access is required.");
  return db.select({
    id: supplierApplications.id,
    businessId: supplierApplications.businessId,
    revision: supplierApplications.revision,
    submittedAt: supplierApplications.submittedAt,
    businessName: businesses.name,
    category: businesses.category,
    state: businesses.state,
    cityLga: businesses.cityLga,
    businessRole: businesses.businessRole,
  }).from(supplierApplications).innerJoin(businesses, eq(supplierApplications.businessId, businesses.id))
    .where(eq(supplierApplications.status, "pending"))
    .orderBy(asc(supplierApplications.submittedAt), asc(supplierApplications.id));
}

export async function getOperatorSupplierApplication(operatorId: string, applicationId: string) {
  const [operator] = await db.select({ id: userRoles.id }).from(userRoles)
    .where(and(eq(userRoles.userId, operatorId), eq(userRoles.role, "operator"))).limit(1);
  if (!operator) throw new AppError(403, "Operator access is required.");
  const [row] = await db.select({
    application: supplierApplications,
    business: businesses,
    applicantName: user.name,
  }).from(supplierApplications)
    .innerJoin(businesses, eq(supplierApplications.businessId, businesses.id))
    .innerJoin(user, eq(supplierApplications.submittedBy, user.id))
    .where(eq(supplierApplications.id, applicationId)).limit(1);
  if (!row) throw new AppError(404, "Supplier application not found.");
  const events = await db.select({
    id: supplierApplicationEvents.id,
    eventType: supplierApplicationEvents.eventType,
    fromStatus: supplierApplicationEvents.fromStatus,
    toStatus: supplierApplicationEvents.toStatus,
    reason: supplierApplicationEvents.reason,
    details: supplierApplicationEvents.details,
    createdAt: supplierApplicationEvents.createdAt,
    actorId: supplierApplicationEvents.actorId,
    actorName: user.name,
  }).from(supplierApplicationEvents)
    .innerJoin(user, eq(supplierApplicationEvents.actorId, user.id))
    .where(eq(supplierApplicationEvents.businessId, row.application.businessId))
    .orderBy(asc(supplierApplicationEvents.createdAt), asc(supplierApplicationEvents.id));
  return { ...row, events };
}

export async function reviewSupplierApplication(
  operatorId: string,
  applicationId: string,
  decision: "approved" | "rejected" | "request_information",
  reason?: string,
) {
  const normalizedReason = reason?.trim();
  if (decision !== "approved" && (!normalizedReason || normalizedReason.length < 5)) {
    throw new AppError(400, "Provide a meaningful review reason of at least five characters.");
  }
  return db.transaction(async (tx) => {
    const [operator] = await tx.select({ id: userRoles.id }).from(userRoles)
      .where(and(eq(userRoles.userId, operatorId), eq(userRoles.role, "operator"))).limit(1);
    if (!operator) throw new AppError(403, "Operator access is required.");
    const [application] = await tx.select().from(supplierApplications)
      .where(eq(supplierApplications.id, applicationId)).for("update").limit(1);
    if (!application) throw new AppError(404, "Supplier application not found.");
    if (application.status !== "pending") throw new AppError(409, "Only pending supplier applications can be reviewed.");
    const [business] = await tx.select().from(businesses)
      .where(eq(businesses.id, application.businessId)).for("update").limit(1);
    if (!business) throw new AppError(404, "Supplier application not found.");
    if (operatorId === application.submittedBy) {
      throw new AppError(403, "You cannot review your own supplier application.");
    }
    if (decision === "approved" && (business.verificationStatus !== "verified"
      || (business.businessRole !== "supplier" && business.businessRole !== "both"))) {
      throw new AppError(409, "The business no longer meets supplier activation requirements.");
    }
    const now = new Date();
    const nextStatus = decision === "request_information" ? "action_required" : decision;
    const [updated] = await tx.update(supplierApplications).set({
      status: nextStatus,
      reviewedAt: now,
      reviewedBy: operatorId,
      rejectionReason: decision === "rejected" ? normalizedReason : null,
    }).where(and(eq(supplierApplications.id, applicationId), eq(supplierApplications.status, "pending"))).returning();
    if (!updated) throw new AppError(409, "This supplier application was reviewed by another operator.");
    await recordEvent(tx, {
      applicationId,
      businessId: application.businessId,
      actorId: operatorId,
      eventType: decision === "request_information" ? "information_requested" : decision,
      fromStatus: "pending",
      toStatus: nextStatus,
      reason: decision === "approved" ? null : normalizedReason,
      details: decision === "approved" ? { activated: true } : {},
    });
    if (decision === "approved") {
      await tx.insert(supplierProfiles).values({
        businessId: application.businessId,
        applicationId,
        description: application.description,
        serviceCoverage: application.serviceCoverage,
        fulfilmentCapabilities: application.fulfilmentCapabilities,
        activatedBy: operatorId,
        activatedAt: now,
        updatedAt: now,
      });
    }
    return updated;
  });
}

export async function getSupplierProfile(userId: string, businessId: string) {
  await requireEligibleBusinessMember(db, userId, businessId, true);
  const [profile] = await db.select({
    businessId: supplierProfiles.businessId,
    description: supplierProfiles.description,
    serviceCoverage: supplierProfiles.serviceCoverage,
    fulfilmentCapabilities: supplierProfiles.fulfilmentCapabilities,
    activatedAt: supplierProfiles.activatedAt,
    updatedAt: supplierProfiles.updatedAt,
  }).from(supplierProfiles).where(eq(supplierProfiles.businessId, businessId)).limit(1);
  if (!profile) throw new AppError(404, "Approved supplier profile not found.");
  return profile;
}

/** Public supplier projection. Keep this allow-list separate from internal business/application records. */
export async function getPublicSupplierProfile(businessId: string) {
  const [row] = await db.select({
    businessName: businesses.name,
    businessRole: businesses.businessRole,
    description: supplierProfiles.description,
    serviceCoverage: supplierProfiles.serviceCoverage,
    fulfilmentCapabilities: supplierProfiles.fulfilmentCapabilities,
    productCategories: supplierApplications.requestedCategories,
  }).from(supplierProfiles)
    .innerJoin(businesses, eq(supplierProfiles.businessId, businesses.id))
    .innerJoin(supplierApplications, eq(supplierProfiles.applicationId, supplierApplications.id))
    .where(and(
      eq(supplierProfiles.businessId, businessId),
      eq(supplierApplications.status, "approved"),
      eq(businesses.verificationStatus, "verified"),
    )).limit(1);
  if (!row || (row.businessRole !== "supplier" && row.businessRole !== "both")) {
    throw new AppError(404, "Supplier profile not found.");
  }
  return {
    businessName: row.businessName,
    description: row.description,
    serviceCoverage: row.serviceCoverage,
    fulfilmentCapabilities: row.fulfilmentCapabilities,
    productCategories: row.productCategories,
    supplierStatus: "approved" as const,
    contactOption: "TradeLoop-mediated" as const,
  };
}

export async function updateSupplierProfile(userId: string, businessId: string, input: SupplierProfileUpdateInput) {
  return db.transaction(async (tx) => {
    await requireEligibleBusinessMember(tx, userId, businessId);
    const [profile] = await tx.select().from(supplierProfiles)
      .where(eq(supplierProfiles.businessId, businessId)).for("update").limit(1);
    if (!profile) throw new AppError(404, "Approved supplier profile not found.");
    const [updated] = await tx.update(supplierProfiles).set({
      ...input,
      updatedAt: new Date(),
    }).where(eq(supplierProfiles.businessId, businessId)).returning();
    await recordEvent(tx, {
      applicationId: profile.applicationId,
      businessId,
      actorId: userId,
      eventType: "profile_updated",
      fromStatus: "approved",
      toStatus: "approved",
      details: { before: profile, after: updated },
    });
    return updated;
  });
}
