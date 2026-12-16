import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { userRoles } from "@/db/schema";
import { AppError } from "@/shared/errors";

async function lockOperatorChanges(tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('tradeloop:operator-role-change'))`);
}

async function setAuditActor(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], actor: { userId: string | null; label: string }) {
  await tx.execute(sql`select
    set_config('tradeloop.operator_actor_id', ${actor.userId ?? ""}, true),
    set_config('tradeloop.operator_actor_label', ${actor.label}, true)`);
}

export async function grantOperatorRole(targetUserId: string, actor: { userId: string | null; label: string }) {
  const actorLabel = actor.label.trim();
  if (!actorLabel || actorLabel.length > 200) throw new AppError(400, "An audit actor label between 1 and 200 characters is required.");

  return db.transaction(async (tx) => {
    await lockOperatorChanges(tx);
    await setAuditActor(tx, { ...actor, label: actorLabel });
    const operators = await tx.select({ userId: userRoles.userId }).from(userRoles)
      .where(eq(userRoles.role, "operator"));

    if (actor.userId) {
      const actorIsOperator = operators.some((operator) => operator.userId === actor.userId);
      if (!actorIsOperator) throw new AppError(403, "An existing operator must grant this role.");
    } else if (operators.length > 0) {
      throw new AppError(403, "Bootstrap grants are allowed only before an operator exists.");
    }

    const [granted] = await tx.insert(userRoles).values({ userId: targetUserId, role: "operator" })
      .onConflictDoNothing().returning({ userId: userRoles.userId });
    return Boolean(granted);
  });
}

export async function revokeOperatorRole(targetUserId: string, actor: { userId: string; label: string }) {
  const actorLabel = actor.label.trim();
  if (!actorLabel || actorLabel.length > 200) throw new AppError(400, "An audit actor label between 1 and 200 characters is required.");

  return db.transaction(async (tx) => {
    await lockOperatorChanges(tx);
    await setAuditActor(tx, { ...actor, label: actorLabel });
    const operators = await tx.select({ userId: userRoles.userId }).from(userRoles)
      .where(eq(userRoles.role, "operator"));
    if (!operators.some((operator) => operator.userId === actor.userId)) {
      throw new AppError(403, "An existing operator must revoke this role.");
    }
    if (targetUserId === actor.userId) throw new AppError(409, "Another operator must revoke your role.");
    if (!operators.some((operator) => operator.userId === targetUserId)) return false;
    if (operators.length <= 1) throw new AppError(409, "The last operator role cannot be revoked.");

    const [revoked] = await tx.delete(userRoles).where(and(
      eq(userRoles.userId, targetUserId), eq(userRoles.role, "operator"),
    )).returning({ userId: userRoles.userId });
    return Boolean(revoked);
  });
}
