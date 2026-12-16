import { z } from "zod";
import { normalizeNigerianPhone } from "@/shared/phone";

const phone = z.string().trim().min(10).max(20).transform((value, context) => {
  const normalized = normalizeNigerianPhone(value);
  if (!normalized) context.addIssue({ code: "custom", message: "Enter a valid Nigerian phone number." });
  return normalized ?? value;
});

export const businessInput = z.object({
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(100),
  contactName: z.string().trim().min(2).max(160),
  email: z.email().max(254),
  phone,
  state: z.string().trim().min(2).max(100),
  cityLga: z.string().trim().min(2).max(120),
  address: z.string().trim().min(5).max(300),
  registrationNumber: z.string().trim().max(80).optional().or(z.literal("")),
  businessRole: z.enum(["buyer", "supplier", "both"]),
});

export const businessUpdateInput = businessInput.partial().refine((data) => Object.keys(data).length > 0, "Provide at least one field to update.");

export const verificationDecisionInput = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("verified"), note: z.string().trim().max(1000).optional() }),
  z.object({ decision: z.literal("rejected"), reason: z.string().trim().min(5).max(1000) }),
]);

export type BusinessInput = z.infer<typeof businessInput>;
