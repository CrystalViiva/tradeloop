import { describe, expect, it } from "vitest";
import { canAccessBusiness, canEditBusiness, canReviewBusiness, canSubmitForReview } from "../src/modules/businesses/policy";
import { normalizeNigerianPhone } from "../src/shared/phone";
import { stripPublicPrivilegeFields } from "../src/modules/identity/signup-policy";

describe("business authorization policy", () => {
  it("limits private business access to members", () => {
    expect(canAccessBusiness(true)).toBe(true);
    expect(canAccessBusiness(false)).toBe(false);
  });
  it("allows owners and admins to edit, but not ordinary members", () => {
    expect(canEditBusiness("owner")).toBe(true);
    expect(canEditBusiness("admin")).toBe(true);
    expect(canEditBusiness("member")).toBe(false);
  });

  it("only allows business administrators to submit unsubmitted or rejected profiles", () => {
    expect(canSubmitForReview("unsubmitted", "owner")).toBe(true);
    expect(canSubmitForReview("rejected", "admin")).toBe(true);
    expect(canSubmitForReview("pending", "owner")).toBe(false);
    expect(canSubmitForReview("verified", "owner")).toBe(false);
    expect(canSubmitForReview("unsubmitted", "member")).toBe(false);
  });

  it("requires both operator access and pending status for review", () => {
    expect(canReviewBusiness(true, "pending")).toBe(true);
    expect(canReviewBusiness(false, "pending")).toBe(false);
    expect(canReviewBusiness(true, "unsubmitted")).toBe(false);
  });
});

describe("public signup role handling", () => {
  it("strips client supplied role and privilege fields", () => {
    const body: Record<string, unknown> = {
      name: "A Buyer", email: "buyer@example.com", password: "long-enough-password",
      role: "operator", roles: ["operator"], isAdmin: true, isOperator: true,
      isSupplier: true, platformRole: "operator", permissions: ["verify"],
    };
    stripPublicPrivilegeFields(body);
    expect(body).toEqual({ name: "A Buyer", email: "buyer@example.com", password: "long-enough-password" });
  });
});

describe("Nigerian phone normalization", () => {
  it.each(["08012345678", "2348012345678", "+234 801 234 5678", "801-234-5678"])("normalizes %s", (phone) => {
    expect(normalizeNigerianPhone(phone)).toBe("+2348012345678");
  });
  it("rejects malformed values", () => expect(normalizeNigerianPhone("12345")).toBeNull());
});
