import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";

loadEnvConfig(process.cwd());
const [{ db }, { user, userRoles }] = await Promise.all([
  import("../src/db"),
  import("../src/db/schema"),
]);

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run operator:grant -- person@example.com");
  process.exitCode = 1;
} else {
  const [account] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (!account) {
    console.error("No account exists for that email. The user must register first.");
    process.exitCode = 1;
  } else {
    await db.insert(userRoles).values({ userId: account.id, role: "operator" }).onConflictDoNothing();
    console.log(`Operator role granted to ${email}.`);
  }
  await db.$client.end();
}
