import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "./auth";
import { db } from "@/db";
import { businesses, businessMemberships, supplierProfiles, userRoles } from "@/db/schema";
import { AppError } from "@/shared/errors";
import { canAccessBusiness } from "@/modules/businesses/policy";

export async function requireUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new AppError(401, "Sign in to continue.");
  return session.user;
}

export async function hasRole(userId: string, role: "operator") {
  const [row] = await db.select({ id: userRoles.id }).from(userRoles)
    .where(and(eq(userRoles.userId, userId), eq(userRoles.role, role))).limit(1);
  return Boolean(row);
}

export async function requireOperator(userId: string) {
  if (!await hasRole(userId, "operator")) throw new AppError(403, "Operator access is required.");
}

export async function requireBusinessMember(userId: string, businessId: string) {
  const [membership] = await db.select({ id: businessMemberships.id }).from(businessMemberships)
    .where(and(eq(businessMemberships.userId, userId), eq(businessMemberships.businessId, businessId))).limit(1);
  if (!canAccessBusiness(Boolean(membership))) throw new AppError(404, "Business not found.");
}

export type SupplierBusinessPermission = "view" | "manage" | "manage_catalog";

/** Supplier capability comes from this business plus this user's membership, never a global user role. */
export async function requireSupplierBusinessAccess(
  userId: string,
  businessId: string,
  permission: SupplierBusinessPermission,
) {
  const [membership] = await db.select({
    businessRole: businesses.businessRole,
    verificationStatus: businesses.verificationStatus,
    membershipRole: businessMemberships.role,
  }).from(businessMemberships).innerJoin(businesses, eq(businesses.id, businessMemberships.businessId))
    .where(and(eq(businessMemberships.businessId, businessId), eq(businessMemberships.userId, userId)))
    .limit(1);

  if (!membership) throw new AppError(404, "Business not found.");
  if (membership.businessRole !== "supplier" && membership.businessRole !== "both") {
    throw new AppError(404, "Supplier business not found.");
  }
  if (permission !== "view" && membership.membershipRole !== "owner" && membership.membershipRole !== "admin") {
    throw new AppError(403, "Business owner or admin access is required.");
  }
  if (permission === "manage_catalog") {
    const [profile] = await db.select({ businessId: supplierProfiles.businessId }).from(supplierProfiles)
      .where(eq(supplierProfiles.businessId, businessId)).limit(1);
    if (!profile || membership.verificationStatus !== "verified") {
      throw new AppError(403, "Only approved, verified suppliers can manage catalogue access.");
    }
  }
}
