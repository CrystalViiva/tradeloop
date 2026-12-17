import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { businesses, businessMemberships, user, userRoles, verificationEvents } from "@/db/schema";
import { AppError } from "@/shared/errors";
import { canAccessBusiness, canEditBusiness, canReviewBusiness, canSubmitForReview } from "./policy";
import { marketDefaults } from "@/shared/env";
import type { BusinessInput } from "./schema";

const businessProjection = {
  id: businesses.id,
  name: businesses.name,
  countryCode: businesses.countryCode,
  category: businesses.category,
  contactName: businesses.contactName,
  email: businesses.email,
  phone: businesses.phone,
  state: businesses.state,
  cityLga: businesses.cityLga,
  address: businesses.address,
  registrationNumber: businesses.registrationNumber,
  businessRole: businesses.businessRole,
  verificationStatus: businesses.verificationStatus,
  submittedAt: businesses.submittedAt,
  reviewedAt: businesses.reviewedAt,
  reviewedBy: businesses.reviewedBy,
  rejectionReason: businesses.rejectionReason,
  createdAt: businesses.createdAt,
  updatedAt: businesses.updatedAt,
};

export async function listMyBusinesses(userId: string) {
  return db.select({ ...businessProjection, membershipRole: businessMemberships.role }).from(businesses)
    .innerJoin(businessMemberships, eq(businesses.id, businessMemberships.businessId))
    .where(eq(businessMemberships.userId, userId));
}

export async function createBusiness(userId: string, data: BusinessInput) {
  const [business] = await db.transaction(async (tx) => {
    const [created] = await tx.insert(businesses).values({
      ...data,
      countryCode: marketDefaults.country,
      registrationNumber: data.registrationNumber || null,
    }).returning(businessProjection);
    await tx.insert(businessMemberships).values({ businessId: created.id, userId, role: "owner" });
    return [created];
  });
  return business;
}

export async function getBusiness(userId: string, businessId: string) {
  const [row] = await db.select(businessProjection).from(businesses)
    .innerJoin(businessMemberships, and(
      eq(businesses.id, businessMemberships.businessId), eq(businessMemberships.userId, userId),
    )).where(eq(businesses.id, businessId)).limit(1);
  if (!canAccessBusiness(Boolean(row))) throw new AppError(404, "Business not found.");
  return row;
}

export async function updateBusiness(userId: string, businessId: string, data: Partial<BusinessInput>) {
  await getBusiness(userId, businessId);
  const [membership] = await db.select({ role: businessMemberships.role }).from(businessMemberships)
    .where(and(eq(businessMemberships.businessId, businessId), eq(businessMemberships.userId, userId))).limit(1);
  if (!membership || !canEditBusiness(membership.role)) throw new AppError(403, "Business owner or admin access is required.");
  const [existing] = await db.select({ verificationStatus: businesses.verificationStatus }).from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (existing?.verificationStatus === "pending" || existing?.verificationStatus === "verified") {
    throw new AppError(409, "Business details cannot be changed while review is pending or after verification.");
  }
  const updateValues = { ...data, updatedAt: new Date() };
  if ("registrationNumber" in data) Object.assign(updateValues, { registrationNumber: data.registrationNumber || null });
  const [updated] = await db.update(businesses).set(updateValues)
    .where(eq(businesses.id, businessId)).returning(businessProjection);
  return updated;
}

export async function submitBusiness(userId: string, businessId: string) {
  return db.transaction(async (tx) => {
    const [business] = await tx.select().from(businesses).innerJoin(businessMemberships, and(
      eq(businesses.id, businessMemberships.businessId), eq(businessMemberships.userId, userId),
    )).where(eq(businesses.id, businessId)).limit(1);
    if (!business) throw new AppError(404, "Business not found.");
    if (!canSubmitForReview(business.businesses.verificationStatus, business.business_memberships.role)) {
      throw new AppError(409, "This business cannot be submitted in its current state.");
    }
    if (!canEditBusiness(business.business_memberships.role)) throw new AppError(403, "Business owner or admin access is required.");
    const fromStatus = business.businesses.verificationStatus;
    const now = new Date();
    const [transitioned] = await tx.update(businesses).set({ verificationStatus: "pending", submittedAt: now, reviewedAt: null, reviewedBy: null, rejectionReason: null, updatedAt: now })
      .where(and(eq(businesses.id, businessId), eq(businesses.verificationStatus, business.businesses.verificationStatus))).returning({ id: businesses.id });
    if (!transitioned) throw new AppError(409, "This application changed while it was being submitted. Refresh and try again.");
    await tx.insert(verificationEvents).values({ businessId, actorId: userId, fromStatus, toStatus: "pending", note: null });
    return { id: businessId, verificationStatus: "pending" as const, submittedAt: now };
  });
}

export async function reviewBusiness(operatorId: string, businessId: string, decision: "verified" | "rejected", note?: string) {
  const normalizedNote = note?.trim();
  if (decision === "rejected" && (!normalizedNote || normalizedNote.length < 5)) {
    throw new AppError(400, "A rejection reason of at least five characters is required.");
  }

  return db.transaction(async (tx) => {
    const [operator] = await tx.select({ id: userRoles.id }).from(userRoles)
      .where(and(eq(userRoles.userId, operatorId), eq(userRoles.role, "operator"))).limit(1);
    if (!operator) throw new AppError(403, "Operator access is required.");
    const [business] = await tx.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
    if (!business) throw new AppError(404, "Business not found.");
    if (!canReviewBusiness(true, business.verificationStatus)) throw new AppError(409, "Only pending applications can be reviewed.");
    const now = new Date();
    const [updated] = await tx.update(businesses).set({
      verificationStatus: decision,
      reviewedAt: now,
      reviewedBy: operatorId,
      rejectionReason: decision === "rejected" ? normalizedNote : null,
      updatedAt: now,
    }).where(and(eq(businesses.id, businessId), eq(businesses.verificationStatus, "pending"))).returning(businessProjection);
    if (!updated) throw new AppError(409, "This application was reviewed by another operator.");
    await tx.insert(verificationEvents).values({ businessId, actorId: operatorId, fromStatus: "pending", toStatus: decision, note: normalizedNote ?? null });
    return updated;
  });
}

export async function listPendingBusinesses(operatorId: string) {
  const [operator] = await db.select({ id: userRoles.id }).from(userRoles)
    .where(and(eq(userRoles.userId, operatorId), eq(userRoles.role, "operator"))).limit(1);
  if (!operator) throw new AppError(403, "Operator access is required.");
  return db.select({ id: businesses.id, name: businesses.name, category: businesses.category, state: businesses.state,
    businessRole: businesses.businessRole, verificationStatus: businesses.verificationStatus, submittedAt: businesses.submittedAt })
    .from(businesses).where(eq(businesses.verificationStatus, "pending"));
}

export async function getOperatorBusinessDetail(operatorId: string, businessId: string) {
  const [operator] = await db.select({ id: userRoles.id }).from(userRoles)
    .where(and(eq(userRoles.userId, operatorId), eq(userRoles.role, "operator"))).limit(1);
  if (!operator) throw new AppError(403, "Operator access is required.");

  const [business] = await db.select(businessProjection).from(businesses)
    .where(eq(businesses.id, businessId)).limit(1);
  if (!business) throw new AppError(404, "Business not found.");

  const events = await db.select({
    id: verificationEvents.id,
    fromStatus: verificationEvents.fromStatus,
    toStatus: verificationEvents.toStatus,
    note: verificationEvents.note,
    createdAt: verificationEvents.createdAt,
    actorId: verificationEvents.actorId,
    actorName: user.name,
  }).from(verificationEvents)
    .innerJoin(user, eq(verificationEvents.actorId, user.id))
    .where(eq(verificationEvents.businessId, businessId))
    .orderBy(asc(verificationEvents.createdAt), asc(verificationEvents.id));

  return { business, events };
}

export async function verificationHistory(userId: string, businessId: string) {
  const [operator] = await db.select({ id: userRoles.id }).from(userRoles)
    .where(and(eq(userRoles.userId, userId), eq(userRoles.role, "operator"))).limit(1);
  if (!operator) throw new AppError(403, "Operator access is required.");
  const [business] = await db.select({ id: businesses.id }).from(businesses)
    .where(eq(businesses.id, businessId)).limit(1);
  if (!business) throw new AppError(404, "Business not found.");
  return db.select({ id: verificationEvents.id, fromStatus: verificationEvents.fromStatus, toStatus: verificationEvents.toStatus,
    note: verificationEvents.note, createdAt: verificationEvents.createdAt, actorId: verificationEvents.actorId })
    .from(verificationEvents).where(eq(verificationEvents.businessId, businessId))
    .orderBy(asc(verificationEvents.createdAt), asc(verificationEvents.id));
}

export async function isBusinessParticipant(userId: string, businessIds: string[]) {
  if (businessIds.length === 0) return false;
  const rows = await db.select({ id: businessMemberships.id }).from(businessMemberships)
    .where(and(eq(businessMemberships.userId, userId), inArray(businessMemberships.businessId, businessIds))).limit(1);
  return rows.length > 0;
}
