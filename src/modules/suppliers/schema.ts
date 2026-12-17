import { z } from "zod";

const nonEmptyText = (max: number) => z.string().trim().min(2).max(max);
const evidenceDeclarationInput = z.object({
  type: nonEmptyText(80),
  description: z.string().trim().min(5).max(500),
}).refine((item) => !/(https?:\/\/|ftp:\/\/|www\.|s3:\/\/|gs:\/\/|file:\/\/|(?:^|\s)(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?)/i.test(`${item.type} ${item.description}`),
  "Evidence URLs are not accepted; file uploads are not available.");

export const serviceCoverageInput = z.array(z.object({
  state: nonEmptyText(100),
  areas: z.array(nonEmptyText(120)).min(1).max(30),
})).min(1).max(37).refine((items) => {
  const states = items.map((item) => item.state.toLocaleLowerCase());
  return new Set(states).size === states.length;
}, "List each state once and group the LGAs or service areas under it.");

const supplierApplicationBaseInput = z.object({
  description: z.string().trim().min(20).max(3000),
  serviceCoverage: serviceCoverageInput,
  requestedCategories: z.array(nonEmptyText(100)).min(1).max(20),
  fulfilmentCapabilities: z.array(nonEmptyText(160)).min(1).max(20),
  evidenceDeclarations: z.array(evidenceDeclarationInput).max(10).default([]),
  responseToRequest: z.string().trim().min(5).max(2000).optional(),
});

export const supplierApplicationInput = supplierApplicationBaseInput.refine((value) => new Set(value.requestedCategories.map((item) => item.toLocaleLowerCase())).size === value.requestedCategories.length,
  "Remove duplicate product categories.");

export const supplierProfileUpdateInput = supplierApplicationBaseInput.omit({ evidenceDeclarations: true, requestedCategories: true, responseToRequest: true });

export const supplierApplicationDecisionInput = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("approved") }),
  z.object({ decision: z.literal("rejected"), reason: z.string().trim().min(5).max(1000) }),
  z.object({ decision: z.literal("request_information"), reason: z.string().trim().min(5).max(1000) }),
]);

export type SupplierApplicationInput = z.infer<typeof supplierApplicationInput>;
export type SupplierProfileUpdateInput = z.infer<typeof supplierProfileUpdateInput>;
