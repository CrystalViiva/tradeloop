import { describe, expect, it } from "vitest";
import { supplierApplicationDecisionInput, supplierApplicationInput } from "../src/modules/suppliers/schema";

const application = {
  description: "A verified supplier of wholesale goods for local businesses.",
  serviceCoverage: [{ state: "Lagos", areas: ["Ikeja", "Surulere"] }],
  requestedCategories: ["Packaged foods"],
  fulfilmentCapabilities: ["Scheduled delivery"],
};

describe("supplier application validation", () => {
  it("accepts an application without optional evidence and does not require CAC", () => {
    expect(supplierApplicationInput.parse(application)).toMatchObject({ evidenceDeclarations: [] });
  });

  it("rejects duplicate service states and duplicate product categories", () => {
    expect(supplierApplicationInput.safeParse({
      ...application,
      serviceCoverage: [...application.serviceCoverage, { state: "lagos", areas: ["Yaba"] }],
    }).success).toBe(false);
    expect(supplierApplicationInput.safeParse({ ...application, requestedCategories: ["Food", "food"] }).success).toBe(false);
  });

  it("rejects external file URLs in evidence metadata and short request responses", () => {
    expect(supplierApplicationInput.safeParse({
      ...application,
      evidenceDeclarations: [{ type: "Evidence", description: "https://example.com/private.pdf" }],
    }).success).toBe(false);
    expect(supplierApplicationInput.safeParse({
      ...application,
      evidenceDeclarations: [{ type: "Evidence", description: "example.com/private.pdf" }],
    }).success).toBe(false);
    expect(supplierApplicationInput.safeParse({
      ...application,
      evidenceDeclarations: [{ type: "Evidence", description: "drive.example.co.uk/private.pdf" }],
    }).success).toBe(false);
    expect(supplierApplicationInput.safeParse({ ...application, responseToRequest: "ok" }).success).toBe(false);
  });

  it("requires meaningful notes for operator rejection and additional-information requests", () => {
    expect(supplierApplicationDecisionInput.safeParse({ decision: "approved" }).success).toBe(true);
    expect(supplierApplicationDecisionInput.safeParse({ decision: "rejected", reason: "no" }).success).toBe(false);
    expect(supplierApplicationDecisionInput.safeParse({ decision: "request_information", reason: "Please clarify delivery dates." }).success).toBe(true);
    expect(supplierApplicationDecisionInput.safeParse({ decision: "request_information", reason: "help" }).success).toBe(false);
  });
});
