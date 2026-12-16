import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { createAuthMiddleware } from "better-auth/api";
import * as schema from "@/db/schema";
import { db } from "@/db";
import { env } from "@/shared/env";
import { stripPublicPrivilegeFields } from "./signup-policy";

export const auth = betterAuth({
  appName: "TradeLoop",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL],
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 12, maxPasswordLength: 128 },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  rateLimit: { enabled: true, window: 60, max: 10 },
  databaseHooks: {
    user: {
      create: {
        after: async (createdUser) => {
          await db.insert(schema.userRoles).values({ userId: createdUser.id, role: "buyer" }).onConflictDoNothing();
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path.startsWith("/sign-up") && ctx.body && typeof ctx.body === "object") {
        const body = ctx.body as Record<string, unknown>;
        stripPublicPrivilegeFields(body);
      }
    }),
  },
});

export type AuthSession = typeof auth.$Infer.Session;
