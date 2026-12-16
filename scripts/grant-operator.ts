import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";

async function main() {
  loadEnvConfig(process.cwd());
  const [{ db }, { user }] = await Promise.all([import("../src/db"), import("../src/db/schema")]);
  const { grantOperatorRole } = await import("../src/modules/identity/operator-role-service");
  const targetEmail = process.argv[2]?.trim().toLowerCase();
  const actorArg = process.argv[3];

  try {
    if (!targetEmail || !actorArg || (!actorArg.startsWith("--by=") && !actorArg.startsWith("--bootstrap-by="))) {
      console.error("Usage: npm run operator:grant -- target@example.com --by=operator@example.com");
      console.error("First operator only: npm run operator:grant -- target@example.com --bootstrap-by='administrator identity'");
      process.exitCode = 1;
    } else {
      const [target] = await db.select({ id: user.id }).from(user).where(eq(user.email, targetEmail)).limit(1);
      if (!target) {
        console.error("No target account exists. The person must register first.");
        process.exitCode = 1;
      } else {
        const bootstrap = actorArg.startsWith("--bootstrap-by=");
        const actorLabel = actorArg.slice(actorArg.indexOf("=") + 1).trim();
        const actorEmail = bootstrap ? null : actorLabel.toLowerCase();
        const [actor] = actorEmail
          ? await db.select({ id: user.id }).from(user).where(eq(user.email, actorEmail)).limit(1)
          : [];
        if (!actorLabel || (actorEmail && !actor)) {
          console.error("Provide an existing operator email, or a non-empty bootstrap actor label.");
          process.exitCode = 1;
        } else {
          const changed = await grantOperatorRole(target.id, { userId: actor?.id ?? null, label: actorLabel });
          console.log(changed ? `Operator role granted to ${targetEmail}.` : `${targetEmail} is already an operator.`);
        }
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Operator grant failed.");
    process.exitCode = 1;
  } finally {
    await db.$client.end();
  }
}

void main();
