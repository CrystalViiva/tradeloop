import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { auth } from "./auth";
import { db } from "@/db";
import { businessMemberships, userRoles } from "@/db/schema";
import { AppError } from "@/shared/errors";
import { canAccessBusiness } from "@/modules/businesses/policy";

export async function requireUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new AppError(401, "Sign in to continue.");
  return session.user;
}

export async function hasRole(userId: string, role: "buyer" | "supplier" | "operator") {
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
