import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";

async function main() {
  loadEnvConfig(process.cwd());
  const [{ db }, { user }] = await Promise.all([import("../src/db"), import("../src/db/schema")]);
  const { revokeOperatorRole } = await import("../src/modules/identity/operator-role-service");
  const targetEmail = process.argv[2]?.trim().toLowerCase();
  const actorArg = process.argv[3]?.trim();
  const actorEmail = actorArg?.startsWith("--by=") ? actorArg.slice("--by=".length).trim().toLowerCase() : null;

  try {
    if (!targetEmail || !actorEmail) {
      console.error("Usage: npm run operator:revoke -- target@example.com --by=operator@example.com");
      process.exitCode = 1;
    } else {
      const [target] = await db.select({ id: user.id }).from(user).where(eq(user.email, targetEmail)).limit(1);
      const [actor] = await db.select({ id: user.id, email: user.email }).from(user).where(eq(user.email, actorEmail)).limit(1);
      if (!target || !actor) {
        console.error("The target and acting operator must both have registered accounts.");
        process.exitCode = 1;
      } else {
        const changed = await revokeOperatorRole(target.id, { userId: actor.id, label: actor.email });
        console.log(changed ? `Operator role revoked from ${targetEmail}.` : `${targetEmail} is not an operator.`);
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Operator revocation failed.");
    process.exitCode = 1;
  } finally {
    await db.$client.end();
  }
}

void main();
