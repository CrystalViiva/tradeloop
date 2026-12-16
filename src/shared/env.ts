import { z } from "zod";
import { defaultMarket } from "./market";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  APP_COUNTRY: z.string().length(2).default(defaultMarket.country),
  APP_CURRENCY: z.string().length(3).default(defaultMarket.currency),
  APP_LOCALE: z.string().default(defaultMarket.locale),
  APP_TIME_ZONE: z.string().default(defaultMarket.timeZone),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  APP_COUNTRY: process.env.APP_COUNTRY,
  APP_CURRENCY: process.env.APP_CURRENCY,
  APP_LOCALE: process.env.APP_LOCALE,
  APP_TIME_ZONE: process.env.APP_TIME_ZONE,
});

export const marketDefaults = Object.freeze({
  country: env.APP_COUNTRY,
  currency: env.APP_CURRENCY,
  locale: env.APP_LOCALE,
  timeZone: env.APP_TIME_ZONE,
  minorUnit: defaultMarket.minorUnit,
});
