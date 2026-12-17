import { loadEnvConfig } from "@next/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

loadEnvConfig(process.cwd());
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error("Set TEST_DATABASE_URL to a separate local database whose name ends in _test.");
const testDatabase = new URL(testDatabaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(testDatabase.hostname)) {
  throw new Error("Integration tests run only against a local PostgreSQL database.");
}
if (!/_test$/i.test(decodeURIComponent(testDatabase.pathname.slice(1)))) {
  throw new Error("Integration tests require a separate database with a name ending in _test.");
}
const configuredUrl = process.env.DATABASE_URL;
if (configuredUrl && new URL(configuredUrl).href === testDatabase.href) {
  throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL.");
}
process.env.DATABASE_URL = testDatabaseUrl;

type TestUser = { id: string; email: string; cookie: string };

describe.sequential("PostgreSQL identity and business integration", () => {
  const label = crypto.randomUUID();
  const users: Record<string, TestUser> = {};
  const businesses: Record<string, { id: string }> = {};
  let requestIp = 1;
  let auth: (typeof import("../src/modules/identity/auth"))["auth"];
  let db: (typeof import("../src/db"))["db"];
  let schema: typeof import("../src/db/schema");
  let service: typeof import("../src/modules/businesses/service");
  let supplierService: typeof import("../src/modules/suppliers/service");
  let catalogueService: typeof import("../src/modules/catalogue/service");
  let identity: typeof import("../src/modules/identity/authorization");
  let operatorRoles: typeof import("../src/modules/identity/operator-role-service");
  let eq: typeof import("drizzle-orm")["eq"];

  async function authCall(path: string, method: "GET" | "POST", body?: unknown, cookie?: string) {
    return auth.handler(new Request("http://localhost:3000/api/auth/" + path, {
      method,
      headers: {
        origin: "http://localhost:3000",
        "x-forwarded-for": "198.51.100." + requestIp++,
        ...(body ? { "content-type": "application/json" } : {}),
        ...(cookie ? { cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }));
  }

  async function register(name: string, injected?: Record<string, unknown>): Promise<TestUser> {
    const email = name + "." + label + "@example.test";
    const response = await authCall("sign-up/email", "POST", {
      name,
      email,
      password: "integration-test-password-2026",
      ...injected,
    });
    expect(response.status).toBe(200);
    const payload = await response.json() as { user: { id: string; email: string } };
    const cookie = response.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    expect(cookie).toContain("session_token");
    return { id: payload.user.id, email: payload.user.email, cookie };
  }

  function businessInput(name: string, businessRole: "buyer" | "supplier" | "both") {
    return {
      name,
      category: "Wholesale groceries",
      contactName: "Integration Contact",
      email: name.toLowerCase().replaceAll(" ", ".") + "@example.test",
      phone: "+2348012345678",
      state: "Lagos",
      cityLga: "Ikeja",
      address: "15 Test Street, Ikeja",
      businessRole,
    };
  }

  beforeAll(async () => {
    const imported = await Promise.all([
      import("../src/modules/identity/auth"),
      import("../src/db"),
      import("../src/db/schema"),
      import("../src/modules/businesses/service"),
      import("../src/modules/suppliers/service"),
      import("../src/modules/identity/authorization"),
      import("../src/modules/identity/operator-role-service"),
      import("drizzle-orm/node-postgres/migrator"),
      import("drizzle-orm"),
      import("../src/modules/catalogue/service"),
    ]);
    auth = imported[0].auth;
    db = imported[1].db;
    schema = imported[2];
    service = imported[3];
    supplierService = imported[4];
    identity = imported[5];
    operatorRoles = imported[6];
    eq = imported[8].eq;
    catalogueService = imported[9];
    await imported[7].migrate(db, { migrationsFolder: "./drizzle" });

    users.supplierOwner = await register("supplier-owner", { platformRole: "operator", role: "operator", isOperator: true });
    users.supplierAdmin = await register("supplier-admin");
    users.supplierMember = await register("supplier-member");
    users.otherSupplierOwner = await register("other-supplier-owner");
    users.buyerOwner = await register("buyer-owner");
    users.operator = await register("operator");
    users.operatorTwo = await register("operator-two");

    businesses.supplierA = await service.createBusiness(users.supplierOwner.id, businessInput("Supplier A", "supplier"));
    businesses.buyerForOwner = await service.createBusiness(users.supplierOwner.id, businessInput("Owner Buyer Business", "buyer"));
    businesses.supplierB = await service.createBusiness(users.otherSupplierOwner.id, businessInput("Supplier B", "both"));
    businesses.buyer = await service.createBusiness(users.buyerOwner.id, businessInput("Buyer Only", "buyer"));
    businesses.supplierToConvert = await service.createBusiness(users.supplierOwner.id, businessInput("Supplier To Convert", "supplier"));
    businesses.reviewApprove = await service.createBusiness(users.supplierOwner.id, businessInput("Review Approval", "supplier"));
    businesses.reviewReject = await service.createBusiness(users.supplierOwner.id, businessInput("Review Rejection", "buyer"));
    businesses.reviewRace = await service.createBusiness(users.supplierOwner.id, businessInput("Concurrent Review", "buyer"));

    await db.insert(schema.businessMemberships).values([
      { businessId: businesses.supplierA.id, userId: users.supplierAdmin.id, role: "admin" },
      { businessId: businesses.supplierA.id, userId: users.supplierMember.id, role: "member" },
    ]);
    const activeOperators = await db.select({ userId: schema.userRoles.userId }).from(schema.userRoles)
      .where(eq(schema.userRoles.role, "operator"));
    await operatorRoles.grantOperatorRole(users.operator.id, {
      userId: activeOperators[0]?.userId ?? null,
      label: activeOperators.length ? "existing integration operator" : "integration bootstrap",
    });
    await operatorRoles.grantOperatorRole(users.operatorTwo.id, { userId: users.operator.id, label: users.operator.email });
  }, 30_000);

  afterAll(async () => {
    if (db) await db.$client.end();
  });

  it("registers, logs in, persists sessions, and retrieves and updates the user profile", async () => {
    const login = await authCall("sign-in/email", "POST", {
      email: users.supplierOwner.email,
      password: "integration-test-password-2026",
    });
    expect(login.status).toBe(200);
    const loginCookie = login.headers.getSetCookie().map((value) => value.split(";", 1)[0]).join("; ");
    expect(loginCookie).toContain("session_token");

    const session = await authCall("get-session", "GET", undefined, loginCookie);
    expect(session.status).toBe(200);
    expect((await session.json()).user.email).toBe(users.supplierOwner.email);
    const sessions = await db.select().from(schema.session).where(eq(schema.session.userId, users.supplierOwner.id));
    expect(sessions.length).toBeGreaterThan(0);

    const updated = await authCall("update-user", "POST", { name: "Supplier Owner Updated" }, loginCookie);
    expect(updated.status).toBe(200);
    const refreshed = await authCall("get-session", "GET", undefined, loginCookie);
    expect((await refreshed.json()).user.name).toBe("Supplier Owner Updated");
  });

  it("does not grant platform roles through public registration and has no buyer baseline role", async () => {
    const rows = await db.select().from(schema.userRoles).where(eq(schema.userRoles.userId, users.supplierOwner.id));
    expect(rows).toEqual([]);
  });

  it("creates multiple businesses and enforces tenant membership and owner/admin/member permissions", async () => {
    const mine = await service.listMyBusinesses(users.supplierOwner.id);
    expect(mine.map((business) => business.id)).toEqual(expect.arrayContaining([
      businesses.supplierA.id,
      businesses.buyerForOwner.id,
    ]));
    await expect(service.getBusiness(users.supplierOwner.id, businesses.supplierA.id))
      .resolves.toMatchObject({ id: businesses.supplierA.id });
    await expect(service.getBusiness(users.supplierOwner.id, businesses.supplierB.id))
      .rejects.toMatchObject({ status: 404 });
    await expect(service.getOperatorBusinessDetail(users.buyerOwner.id, businesses.supplierA.id))
      .rejects.toMatchObject({ status: 403 });
    await expect(service.getOperatorBusinessDetail(users.operator.id, crypto.randomUUID()))
      .rejects.toMatchObject({ status: 404 });
    await expect(service.updateBusiness(users.supplierMember.id, businesses.supplierA.id, { category: "Restricted" }))
      .rejects.toMatchObject({ status: 403 });
    await expect(service.updateBusiness(users.supplierAdmin.id, businesses.supplierA.id, { category: "Admin updated" }))
      .resolves.toMatchObject({ category: "Admin updated" });
    await expect(service.updateBusiness(users.supplierOwner.id, businesses.supplierA.id, { address: "Updated supplier address" }))
      .resolves.toMatchObject({ address: "Updated supplier address" });
  });

  it("scopes supplier capabilities to business capability and membership role", async () => {
    await expect(identity.requireSupplierBusinessAccess(users.supplierOwner.id, businesses.supplierA.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 403 });
    await expect(identity.requireSupplierBusinessAccess(users.supplierAdmin.id, businesses.supplierA.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 403 });
    await expect(identity.requireSupplierBusinessAccess(users.supplierAdmin.id, businesses.supplierA.id, "manage"))
      .resolves.toBeUndefined();
    await expect(identity.requireSupplierBusinessAccess(users.supplierMember.id, businesses.supplierA.id, "view"))
      .resolves.toBeUndefined();
    await expect(identity.requireSupplierBusinessAccess(users.supplierMember.id, businesses.supplierA.id, "manage"))
      .rejects.toMatchObject({ status: 403 });
    await expect(identity.requireSupplierBusinessAccess(users.supplierMember.id, businesses.supplierA.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 403 });
    await expect(identity.requireSupplierBusinessAccess(users.buyerOwner.id, businesses.buyer.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 404 });
    await expect(identity.requireSupplierBusinessAccess(users.buyerOwner.id, businesses.buyer.id, "view"))
      .rejects.toMatchObject({ status: 404 });
    await expect(identity.requireSupplierBusinessAccess(users.supplierOwner.id, businesses.supplierB.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 404 });
    await service.updateBusiness(users.supplierOwner.id, businesses.supplierToConvert.id, { businessRole: "buyer" });
    await expect(identity.requireSupplierBusinessAccess(users.supplierOwner.id, businesses.supplierToConvert.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 404 });
  });

  it("keeps operator authorization independent and audits grants and revocations", async () => {
    await expect(identity.requireOperator(users.operator.id)).resolves.toBeUndefined();
    await expect(identity.requireOperator(users.supplierOwner.id)).rejects.toMatchObject({ status: 403 });
    await expect(identity.requireSupplierBusinessAccess(users.operator.id, businesses.supplierA.id, "manage_catalog"))
      .rejects.toMatchObject({ status: 404 });
    await expect(service.listPendingBusinesses(users.supplierOwner.id)).rejects.toMatchObject({ status: 403 });
    await expect(service.verificationHistory(users.supplierOwner.id, businesses.reviewApprove.id)).rejects.toMatchObject({ status: 403 });
    await expect(service.getOperatorBusinessDetail(users.supplierOwner.id, businesses.reviewApprove.id)).rejects.toMatchObject({ status: 403 });
    await expect(service.reviewBusiness(users.supplierOwner.id, businesses.supplierA.id, "verified"))
      .rejects.toMatchObject({ status: 403 });

    expect(await operatorRoles.revokeOperatorRole(users.operatorTwo.id, {
      userId: users.operator.id,
      label: users.operator.email,
    })).toBe(true);
    await expect(identity.requireOperator(users.operatorTwo.id)).rejects.toMatchObject({ status: 403 });
    await expect(operatorRoles.revokeOperatorRole(users.operator.id, {
      userId: users.operator.id,
      label: users.operator.email,
    })).rejects.toMatchObject({ status: 409 });
    const events = await db.select().from(schema.operatorRoleEvents)
      .where(eq(schema.operatorRoleEvents.targetUserId, users.operatorTwo.id));
    expect(events.map((event) => event.action)).toEqual(["granted", "revoked"]);
    expect(events.every((event) => Boolean(event.actorLabel))).toBe(true);
    await expect(db.$client.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'operator')", [users.supplierAdmin.id]))
      .rejects.toMatchObject({ code: "42501", message: expect.stringMatching(/audit actor label/i) });
  });

  it("submits, approves, rejects, records history, and serializes concurrent decisions", async () => {
    await expect(service.submitBusiness(users.supplierMember.id, businesses.supplierA.id))
      .rejects.toMatchObject({ status: 409 });
    await service.submitBusiness(users.supplierOwner.id, businesses.reviewApprove.id);
    await service.submitBusiness(users.supplierOwner.id, businesses.reviewReject.id);
    await service.submitBusiness(users.supplierOwner.id, businesses.reviewRace.id);
    const pending = await service.listPendingBusinesses(users.operator.id);
    expect(pending.map((business) => business.id)).toEqual(expect.arrayContaining([
      businesses.reviewApprove.id,
      businesses.reviewReject.id,
      businesses.reviewRace.id,
    ]));

    await expect(service.reviewBusiness(users.operator.id, businesses.reviewReject.id, "rejected", "   "))
      .rejects.toMatchObject({ status: 400 });
    await service.reviewBusiness(users.operator.id, businesses.reviewApprove.id, "verified", "Reviewed documents");
    await expect(service.reviewBusiness(users.operator.id, businesses.reviewApprove.id, "verified"))
      .rejects.toMatchObject({ status: 409 });
    await service.reviewBusiness(users.operator.id, businesses.reviewReject.id, "rejected", "Missing registration proof");
    const race = await Promise.allSettled([
      service.reviewBusiness(users.operator.id, businesses.reviewRace.id, "verified"),
      service.reviewBusiness(users.operator.id, businesses.reviewRace.id, "rejected", "Concurrent rejection reason"),
    ]);
    expect(race.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(race.filter((result) => result.status === "rejected")).toHaveLength(1);

    const approvedHistory = await service.verificationHistory(users.operator.id, businesses.reviewApprove.id);
    const rejectedHistory = await service.verificationHistory(users.operator.id, businesses.reviewReject.id);
    expect(approvedHistory.map((event) => event.toStatus)).toEqual(["pending", "verified"]);
    expect(rejectedHistory.map((event) => event.toStatus)).toEqual(["pending", "rejected"]);
    expect(rejectedHistory.at(-1)?.note).toBe("Missing registration proof");

    const detail = await service.getOperatorBusinessDetail(users.operator.id, businesses.reviewApprove.id);
    expect(detail.business).toMatchObject({
      name: "Review Approval", category: "Wholesale groceries", contactName: "Integration Contact",
      email: "review.approval@example.test", phone: "+2348012345678", countryCode: "NG",
      state: "Lagos", cityLga: "Ikeja", address: "15 Test Street, Ikeja", businessRole: "supplier",
      verificationStatus: "verified",
    });
    expect(detail.events.map((event) => event.toStatus)).toEqual(["pending", "verified"]);
    expect(detail.events.at(-1)?.actorName).toBe("operator");
    await expect(service.getOperatorBusinessDetail(users.buyerOwner.id, businesses.reviewApprove.id))
      .rejects.toMatchObject({ status: 403 });
    await expect(service.verificationHistory(users.operator.id, crypto.randomUUID()))
      .rejects.toMatchObject({ status: 404 });
  });

  it("enforces verification event immutability in PostgreSQL", async () => {
    const events = await db.select().from(schema.verificationEvents)
      .where(eq(schema.verificationEvents.businessId, businesses.reviewApprove.id));
    expect(events).toHaveLength(2);
    await expect(db.$client.query('UPDATE verification_events SET note = $1 WHERE id = $2', ["tamper", events[0].id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/immutable/i) });
    await expect(db.$client.query("DELETE FROM verification_events WHERE id = $1", [events[0].id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/immutable/i) });
    const roleEvents = await db.select().from(schema.operatorRoleEvents)
      .where(eq(schema.operatorRoleEvents.targetUserId, users.operatorTwo.id));
    await expect(db.$client.query("UPDATE operator_role_events SET actor_label = $1 WHERE id = $2", ["tamper", roleEvents[0].id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/immutable/i) });
  });

  it("runs the supplier application, information request, resubmission, rejection and activation workflow safely", async () => {
    const input = {
      description: "A verified wholesale supplier serving Lagos retailers.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja", "Surulere"] }],
      requestedCategories: ["Packaged foods", "Household goods"],
      fulfilmentCapabilities: ["Scheduled delivery", "Bulk pickup"],
      evidenceDeclarations: [{ type: "Trade references", description: "Can provide two current wholesale references." }],
    };
    const verifyBusiness = async (businessId: string, ownerId: string) => {
      await service.submitBusiness(ownerId, businessId);
      await service.reviewBusiness(users.operator.id, businessId, "verified");
    };

    const unverified = await service.createBusiness(users.supplierOwner.id, businessInput("Unverified 2A Supplier", "supplier"));
    await expect(supplierService.submitSupplierApplication(users.supplierOwner.id, unverified.id, input))
      .rejects.toMatchObject({ status: 409 });

    const buyer = await service.createBusiness(users.buyerOwner.id, businessInput("Verified Buyer 2A", "buyer"));
    await verifyBusiness(buyer.id, users.buyerOwner.id);
    await expect(supplierService.submitSupplierApplication(users.buyerOwner.id, buyer.id, input))
      .rejects.toMatchObject({ status: 409 });

    const workflow = await service.createBusiness(users.supplierOwner.id, businessInput("Supplier Workflow 2A", "supplier"));
    await db.insert(schema.businessMemberships).values([
      { businessId: workflow.id, userId: users.supplierAdmin.id, role: "admin" },
      { businessId: workflow.id, userId: users.supplierMember.id, role: "member" },
    ]);
    await verifyBusiness(workflow.id, users.supplierOwner.id);
    await expect(supplierService.getMySupplierApplication(users.supplierMember.id, workflow.id))
      .rejects.toMatchObject({ status: 403 });
    await expect(supplierService.getMySupplierApplication(users.otherSupplierOwner.id, workflow.id))
      .rejects.toMatchObject({ status: 404 });

    const first = await supplierService.submitSupplierApplication(users.supplierOwner.id, workflow.id, input);
    expect(first).toMatchObject({ revision: 1, status: "pending", previousApplicationId: null });
    await expect(supplierService.submitSupplierApplication(users.supplierAdmin.id, workflow.id, input))
      .rejects.toMatchObject({ status: 409 });
    await expect(db.$client.query("UPDATE supplier_applications SET description = $1 WHERE id = $2", ["tampered", first.id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/immutable/i) });
    await expect(supplierService.reviewSupplierApplication(users.supplierAdmin.id, first.id, "approved"))
      .rejects.toMatchObject({ status: 403 });
    await expect(supplierService.reviewSupplierApplication(users.operator.id, first.id, "request_information", "   "))
      .rejects.toMatchObject({ status: 400 });

    const requested = await supplierService.reviewSupplierApplication(users.operator.id, first.id, "request_information", "Please clarify your delivery schedule and add one service area.");
    expect(requested.status).toBe("action_required");
    await expect(supplierService.submitSupplierApplication(users.supplierOwner.id, workflow.id, input))
      .rejects.toMatchObject({ status: 400 });
    await expect(supplierService.submitSupplierApplication(users.supplierMember.id, workflow.id, {
      ...input, responseToRequest: "I have provided the details requested.",
    })).rejects.toMatchObject({ status: 403 });

    const response = "Delivery runs on Tuesdays and Fridays; we also serve Yaba.";
    const second = await supplierService.submitSupplierApplication(users.supplierAdmin.id, workflow.id, {
      ...input,
      description: "A verified wholesale supplier serving Lagos retailers and institutions.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja", "Surulere", "Yaba"] }],
      responseToRequest: response,
    });
    expect(second).toMatchObject({ revision: 2, status: "pending", previousApplicationId: first.id });
    const [preservedFirst] = await db.select().from(schema.supplierApplications).where(eq(schema.supplierApplications.id, first.id));
    expect(preservedFirst).toMatchObject({ status: "action_required", revision: 1, description: input.description });
    const history = await db.select().from(schema.supplierApplicationEvents)
      .where(eq(schema.supplierApplicationEvents.businessId, workflow.id));
    expect(history.map((event) => event.eventType)).toEqual(["submitted", "information_requested", "resubmitted"]);
    expect(history[2].details).toMatchObject({ responseToRequest: response });
    expect(history[1].reason).toContain("clarify your delivery schedule");
    await expect(supplierService.listPendingSupplierApplications(users.supplierOwner.id))
      .rejects.toMatchObject({ status: 403 });
    await expect(supplierService.getOperatorSupplierApplication(users.supplierAdmin.id, second.id))
      .rejects.toMatchObject({ status: 403 });
    await expect(supplierService.getMySupplierApplication(users.otherSupplierOwner.id, workflow.id))
      .rejects.toMatchObject({ status: 404 });

    const approved = await supplierService.reviewSupplierApplication(users.operator.id, second.id, "approved");
    expect(approved.status).toBe("approved");
    const [profileRow] = await db.select().from(schema.supplierProfiles).where(eq(schema.supplierProfiles.businessId, workflow.id));
    expect(profileRow).toMatchObject({ businessId: workflow.id, applicationId: second.id, activatedBy: users.operator.id });
    const internalProfile = await supplierService.getSupplierProfile(users.supplierMember.id, workflow.id);
    expect(internalProfile).not.toHaveProperty("activatedBy");
    expect(internalProfile).not.toHaveProperty("applicationId");
    const publicProfile = await supplierService.getPublicSupplierProfile(workflow.id);
    expect(publicProfile).toEqual({
      businessName: "Supplier Workflow 2A",
      description: second.description,
      serviceCoverage: second.serviceCoverage,
      fulfilmentCapabilities: second.fulfilmentCapabilities,
      productCategories: second.requestedCategories,
      supplierStatus: "approved",
      contactOption: "TradeLoop-mediated",
    });
    expect(publicProfile).not.toHaveProperty("email");
    expect(publicProfile).not.toHaveProperty("phone");
    expect(publicProfile).not.toHaveProperty("address");
    expect(publicProfile).not.toHaveProperty("evidenceDeclarations");
    const [unchangedBusiness] = await db.select({ businessRole: schema.businesses.businessRole })
      .from(schema.businesses).where(eq(schema.businesses.id, workflow.id));
    expect(unchangedBusiness.businessRole).toBe("supplier");

    const rejectedBusiness = await service.createBusiness(users.supplierAdmin.id, businessInput("Rejected 2A Supplier", "both"));
    await verifyBusiness(rejectedBusiness.id, users.supplierAdmin.id);
    const rejectedApplication = await supplierService.submitSupplierApplication(users.supplierAdmin.id, rejectedBusiness.id, input);
    await expect(supplierService.reviewSupplierApplication(users.operator.id, rejectedApplication.id, "rejected", "  "))
      .rejects.toMatchObject({ status: 400 });
    const rejected = await supplierService.reviewSupplierApplication(users.operator.id, rejectedApplication.id, "rejected", "Please add your current delivery coverage.");
    expect(rejected.status).toBe("rejected");
    const corrected = await supplierService.submitSupplierApplication(users.supplierAdmin.id, rejectedBusiness.id, input);
    expect(corrected).toMatchObject({ revision: 2, status: "pending", previousApplicationId: rejectedApplication.id });
    const [preservedRejected] = await db.select().from(schema.supplierApplications)
      .where(eq(schema.supplierApplications.id, rejectedApplication.id));
    expect(preservedRejected).toMatchObject({ status: "rejected", rejectionReason: "Please add your current delivery coverage." });

    const selfReviewBusiness = await service.createBusiness(users.supplierOwner.id, businessInput("Operator Applicant 2A", "supplier"));
    await db.insert(schema.businessMemberships).values({ businessId: selfReviewBusiness.id, userId: users.operator.id, role: "admin" });
    await verifyBusiness(selfReviewBusiness.id, users.supplierOwner.id);
    const selfApplication = await supplierService.submitSupplierApplication(users.operator.id, selfReviewBusiness.id, input);
    await expect(supplierService.reviewSupplierApplication(users.operator.id, selfApplication.id, "approved"))
      .rejects.toMatchObject({ status: 403 });

    await operatorRoles.grantOperatorRole(users.operatorTwo.id, { userId: users.operator.id, label: users.operator.email });
    const concurrentBusiness = await service.createBusiness(users.otherSupplierOwner.id, businessInput("Concurrent 2A Supplier", "supplier"));
    await verifyBusiness(concurrentBusiness.id, users.otherSupplierOwner.id);
    const concurrentApplication = await supplierService.submitSupplierApplication(users.otherSupplierOwner.id, concurrentBusiness.id, input);
    const decisions = await Promise.allSettled([
      supplierService.reviewSupplierApplication(users.operator.id, concurrentApplication.id, "approved"),
      supplierService.reviewSupplierApplication(users.operatorTwo.id, concurrentApplication.id, "rejected", "Please confirm supplier coverage details."),
    ]);
    expect(decisions.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(decisions.filter((result) => result.status === "rejected")).toHaveLength(1);
    const [concurrentFinal] = await db.select().from(schema.supplierApplications)
      .where(eq(schema.supplierApplications.id, concurrentApplication.id));
    expect(["approved", "rejected"]).toContain(concurrentFinal.status);
    const concurrentHistory = await db.select().from(schema.supplierApplicationEvents)
      .where(eq(schema.supplierApplicationEvents.applicationId, concurrentApplication.id));
    expect(concurrentHistory.filter((event) => event.eventType === "approved" || event.eventType === "rejected")).toHaveLength(1);
  }, 30_000);

  it("manages supplier catalogue drafts, pricing history, publication, archiving and tenant boundaries", async () => {
    const applicationInput = {
      description: "A verified supplier of wholesale goods for local businesses.",
      serviceCoverage: [{ state: "Lagos", areas: ["Ikeja"] }],
      requestedCategories: ["Packaged foods"],
      fulfilmentCapabilities: ["Scheduled delivery"],
      evidenceDeclarations: [],
    };
    const business = await service.createBusiness(users.supplierOwner.id, businessInput("Catalogue Supplier", "supplier"));
    await db.insert(schema.businessMemberships).values([
      { businessId: business.id, userId: users.supplierAdmin.id, role: "admin" },
      { businessId: business.id, userId: users.supplierMember.id, role: "member" },
    ]);
    await service.submitBusiness(users.supplierOwner.id, business.id);
    await service.reviewBusiness(users.operator.id, business.id, "verified");
    const application = await supplierService.submitSupplierApplication(users.supplierOwner.id, business.id, applicationInput);
    await supplierService.reviewSupplierApplication(users.operator.id, application.id, "approved");

    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase();
    const createTerm = (kind: "category" | "unit" | "currency" | "pricing_basis", code: string, label: string) =>
      catalogueService.createOperatorCatalogTerm(users.operator.id, { kind, code: `${code}_${suffix}`, label });
    const category = await createTerm("category", "GRAINS", "Grains and pulses");
    const unit = await createTerm("unit", "BAG", "Bag");
    const currencyCode = suffix.slice(0, 3).replace(/[0-9]/g, (digit) => String.fromCharCode(65 + Number(digit)));
    const currency = await catalogueService.createOperatorCatalogTerm(users.operator.id, { kind: "currency", code: currencyCode, label: "Test currency" });
    const basis = await createTerm("pricing_basis", "STATED", "Supplier-stated basis");
    const editable = await createTerm("category", "PREUSE", "Pre-use label");
    const renamed = await catalogueService.renameOperatorCatalogTerm(users.operator.id, editable.id, "Reviewed pre-use label");
    expect(renamed.label).toBe("Reviewed pre-use label");
    await expect(catalogueService.renameOperatorCatalogTerm(users.supplierAdmin.id, editable.id, "Unauthorized label"))
      .rejects.toMatchObject({ status: 403 });
    await expect(catalogueService.createOperatorCatalogTerm(users.operator.id, {
      kind: "category", code: `GRAINS_${suffix}`, label: "Duplicate code",
    })).rejects.toMatchObject({ status: 409 });
    const editableHistory = await catalogueService.getOperatorCatalogTermEvents(users.operator.id, editable.id);
    expect(editableHistory.map((event) => event.eventType)).toEqual(["created", "renamed"]);
    await expect(db.$client.query("UPDATE supplier_catalog_terms SET code = $1 WHERE id = $2", [`MUTATED_${suffix}`, editable.id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/identity is immutable/i) });
    await expect(catalogueService.createOperatorCatalogTerm(users.supplierAdmin.id, {
      kind: "category", code: `DENIED_${suffix}`, label: "Unauthorized",
    })).rejects.toMatchObject({ status: 403 });
    await expect(catalogueService.listOperatorCatalogTerms(users.supplierAdmin.id)).rejects.toMatchObject({ status: 403 });

    const productInput = {
      categoryTermId: category.id,
      name: "Dried beans",
      description: "Supplier-declared dried beans listing for wholesale buyers.",
      unitTermId: unit.id,
      minimumOrderQuantity: 5,
      priceAmount: "1250.2500",
      currencyTermId: currency.id,
      pricingBasisTermId: basis.id,
      declaredAvailability: "Supplier reports availability this month; contact to reconfirm.",
    };
    const unapproved = await service.createBusiness(users.supplierOwner.id, businessInput("Unapproved Catalogue Supplier", "supplier"));
    await expect(catalogueService.createSupplierProduct(users.supplierOwner.id, unapproved.id, productInput))
      .rejects.toMatchObject({ status: 403 });
    await expect(catalogueService.createSupplierProduct(users.supplierOwner.id, business.id, {
      ...productInput, unitTermId: category.id,
    })).rejects.toMatchObject({ status: 400 });

    const draft = await catalogueService.createSupplierProduct(users.supplierOwner.id, business.id, productInput);
    expect(draft).toMatchObject({ status: "draft", version: 1, priceVersion: 1, priceAmount: "1250.2500" });
    await expect(catalogueService.renameOperatorCatalogTerm(users.operator.id, category.id, "Renamed after product use"))
      .rejects.toMatchObject({ status: 409 });
    await expect(db.$client.query("UPDATE supplier_catalog_terms SET label = $1 WHERE id = $2", ["Unsafe direct rename", category.id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/product history cannot be renamed/i) });
    const memberPage = await catalogueService.listSupplierProducts(users.supplierMember.id, business.id, { limit: 1, offset: 0 });
    expect(memberPage).toMatchObject({ total: 1, limit: 1, offset: 0 });
    expect(memberPage.products).toHaveLength(1);
    const categorySearch = await catalogueService.listSupplierProducts(users.supplierOwner.id, business.id, {
      limit: 20, offset: 0, q: "Grains",
    });
    expect(categorySearch.products.map((product) => product.id)).toContain(draft.id);
    await expect(catalogueService.createSupplierProduct(users.supplierMember.id, business.id, productInput))
      .rejects.toMatchObject({ status: 403 });
    await expect(catalogueService.getSupplierProduct(users.otherSupplierOwner.id, business.id, draft.id))
      .rejects.toMatchObject({ status: 404 });
    await expect(catalogueService.updateSupplierProduct(users.operator.id, business.id, draft.id, {
      ...productInput, expectedVersion: 1,
    })).rejects.toMatchObject({ status: 404 });
    await expect(catalogueService.getSupplierProduct(users.otherSupplierOwner.id, businesses.supplierB.id, draft.id))
      .rejects.toMatchObject({ status: 404 });

    const changedAvailability = "Supplier reports availability next month; contact to reconfirm.";
    const updated = await catalogueService.updateSupplierProduct(users.supplierAdmin.id, business.id, draft.id, {
      ...productInput, priceAmount: "1299.5000", declaredAvailability: changedAvailability, expectedVersion: 1,
    });
    expect(updated).toMatchObject({ version: 2, priceVersion: 2, priceAmount: "1299.5000" });
    expect(updated.availabilityUpdatedAt.getTime()).toBeGreaterThan(draft.availabilityUpdatedAt.getTime());
    await expect(catalogueService.updateSupplierProduct(users.supplierOwner.id, business.id, draft.id, {
      ...productInput, expectedVersion: 1,
    })).rejects.toMatchObject({ status: 409 });
    const detail = await catalogueService.getSupplierProduct(users.supplierMember.id, business.id, draft.id);
    expect(detail.prices.map((row) => [row.version, row.amount])).toEqual([[1, "1250.2500"], [2, "1299.5000"]]);
    expect(detail.events.map((event) => event.eventType)).toEqual(["created", "updated"]);
    await expect(catalogueService.getPublicSupplierProducts(business.id)).resolves.toEqual([]);

    const published = await catalogueService.publishSupplierProduct(users.supplierOwner.id, business.id, draft.id, 2);
    expect(published).toMatchObject({ status: "published", version: 3 });
    const publicProducts = await catalogueService.getPublicSupplierProducts(business.id);
    expect(publicProducts).toMatchObject([{
      id: draft.id, name: "Dried beans", category: "Grains and pulses", unit: "Bag",
      minimumOrderQuantity: 5,
      indicativePrice: { amount: "1299.5000", currency: currencyCode, pricingBasis: "Supplier-stated basis", indicative: true },
      declaredAvailability: changedAvailability,
    }]);
    expect(publicProducts[0].category).toBe("Grains and pulses");
    expect(publicProducts[0]).not.toHaveProperty("businessId");
    expect(publicProducts[0]).not.toHaveProperty("createdBy");
    expect(publicProducts[0]).not.toHaveProperty("version");
    expect(publicProducts[0]).not.toHaveProperty("status");

    const marketplaceResults = await catalogueService.searchPublicMarketplaceProducts({ page: 1, pageSize: 10, q: "beans" });
    expect(marketplaceResults).toMatchObject({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    expect(marketplaceResults.products).toMatchObject([{
      id: draft.id,
      name: "Dried beans",
      supplier: { businessId: business.id, businessName: "Catalogue Supplier" },
      indicativePrice: { amount: "1299.5000", currency: currencyCode, indicative: true },
    }]);
    expect(marketplaceResults.products[0]).not.toHaveProperty("createdBy");
    expect(marketplaceResults.products[0]).not.toHaveProperty("status");
    expect(marketplaceResults.products[0]).not.toHaveProperty("version");
    expect(marketplaceResults.products[0].supplier).not.toHaveProperty("address");
    await expect(catalogueService.searchPublicMarketplaceProducts({ page: 1, pageSize: 10, q: "beans", state: "Ogun" }))
      .resolves.toMatchObject({ total: 0, products: [] });
    await expect(catalogueService.searchPublicMarketplaceProducts({ page: 1, pageSize: 10, q: "beans", state: "LAGOS", lga: "ikeja" }))
      .resolves.toMatchObject({ total: 1, products: [expect.objectContaining({ id: draft.id })] });
    await expect(catalogueService.searchPublicMarketplaceProducts({ page: 1, pageSize: 10, categoryId: category.id }))
      .resolves.toMatchObject({ total: 1, products: [expect.objectContaining({ id: draft.id })] });
    await expect(catalogueService.searchPublicMarketplaceProducts({ page: 1, pageSize: 10, categoryId: crypto.randomUUID() }))
      .rejects.toMatchObject({ status: 400 });
    await expect(catalogueService.searchPublicMarketplaceProducts({ page: 1, pageSize: 10, q: "no-such-product" }))
      .resolves.toMatchObject({ total: 0, totalPages: 0, products: [] });
    await expect(catalogueService.getPublicMarketplaceProduct(draft.id)).resolves.toMatchObject({
      id: draft.id, supplier: { businessId: business.id },
    });
    await expect(catalogueService.getPublicMarketplaceProduct(crypto.randomUUID())).rejects.toMatchObject({ status: 404 });
    await expect(catalogueService.listPublicMarketplaceCategories()).resolves.toEqual(expect.arrayContaining([
      { id: category.id, label: "Grains and pulses" },
    ]));

    const [marketplaceProductsRoute, marketplaceCategoriesRoute, marketplaceProductRoute, supplierStorefrontRoute] = await Promise.all([
      import("../src/app/api/marketplace/products/route"),
      import("../src/app/api/marketplace/categories/route"),
      import("../src/app/api/marketplace/products/[productId]/route"),
      import("../src/app/api/suppliers/[businessId]/route"),
    ]);
    const anonymousSearchResponse = await marketplaceProductsRoute.GET(
      new Request("http://localhost/api/marketplace/products?q=beans"),
    );
    expect(anonymousSearchResponse.status).toBe(200);
    const anonymousSearch = await anonymousSearchResponse.json() as { products: Array<Record<string, unknown>> };
    expect(anonymousSearch.products).toEqual(expect.arrayContaining([expect.objectContaining({ id: draft.id })]));
    expect(anonymousSearch.products[0]).not.toHaveProperty("createdBy");
    expect(anonymousSearch.products[0]).not.toHaveProperty("status");
    expect(anonymousSearch.products[0].supplier).not.toHaveProperty("address");

    const anonymousCategoriesResponse = await marketplaceCategoriesRoute.GET();
    expect(anonymousCategoriesResponse.status).toBe(200);
    expect(await anonymousCategoriesResponse.json()).toMatchObject({ categories: expect.arrayContaining([
      { id: category.id, label: "Grains and pulses" },
    ]) });

    const anonymousDetailResponse = await marketplaceProductRoute.GET(
      new Request(`http://localhost/api/marketplace/products/${draft.id}`),
      { params: Promise.resolve({ productId: draft.id }) },
    );
    expect(anonymousDetailResponse.status).toBe(200);
    const anonymousDetail = await anonymousDetailResponse.json() as {
      product: Record<string, unknown>;
      supplier: Record<string, unknown>;
    };
    expect(anonymousDetail.product).toMatchObject({ id: draft.id, name: "Dried beans" });
    expect(anonymousDetail.supplier).toMatchObject({ businessName: "Catalogue Supplier", supplierStatus: "approved" });
    for (const privateField of ["email", "phone", "address", "application", "evidenceDeclarations", "internalNotes"]) {
      expect(anonymousDetail.supplier).not.toHaveProperty(privateField);
    }

    const anonymousStorefrontResponse = await supplierStorefrontRoute.GET(
      new Request(`http://localhost/api/suppliers/${business.id}`),
      { params: Promise.resolve({ businessId: business.id }) },
    );
    expect(anonymousStorefrontResponse.status).toBe(200);
    const anonymousStorefront = await anonymousStorefrontResponse.json() as { supplier: Record<string, unknown> };
    expect(anonymousStorefront.supplier).toMatchObject({ businessName: "Catalogue Supplier", supplierStatus: "approved" });
    for (const privateField of ["email", "phone", "address", "application", "evidenceDeclarations", "internalNotes", "members"]) {
      expect(anonymousStorefront.supplier).not.toHaveProperty(privateField);
    }

    const secondDraft = await catalogueService.createSupplierProduct(users.supplierOwner.id, business.id, {
      ...productInput, name: "Black-eyed beans",
    });
    await catalogueService.setOperatorCatalogTermActive(users.operator.id, category.id, false);
    await expect(catalogueService.publishSupplierProduct(users.supplierOwner.id, business.id, secondDraft.id, 1))
      .rejects.toMatchObject({ status: 400 });
    await catalogueService.setOperatorCatalogTermActive(users.operator.id, category.id, true);

    const raced = await Promise.allSettled([
      catalogueService.updateSupplierProduct(users.supplierOwner.id, business.id, draft.id, {
        ...productInput, name: "Dried beans updated A", expectedVersion: 3,
      }),
      catalogueService.updateSupplierProduct(users.supplierAdmin.id, business.id, draft.id, {
        ...productInput, name: "Dried beans updated B", expectedVersion: 3,
      }),
    ]);
    expect(raced.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(raced.filter((result) => result.status === "rejected")).toHaveLength(1);
    const [event] = await db.select().from(schema.supplierProductEvents)
      .where(eq(schema.supplierProductEvents.productId, draft.id)).orderBy(schema.supplierProductEvents.createdAt);
    await expect(db.$client.query("UPDATE supplier_product_events SET snapshot = '{}'::jsonb WHERE id = $1", [event.id]))
      .rejects.toMatchObject({ code: "55000", message: expect.stringMatching(/immutable/i) });

    const archived = await catalogueService.archiveSupplierProduct(users.supplierAdmin.id, business.id, draft.id, 4);
    expect(archived.status).toBe("archived");
    await expect(catalogueService.getPublicSupplierProducts(business.id)).resolves.toEqual([]);
    await expect(catalogueService.updateSupplierProduct(users.supplierOwner.id, business.id, draft.id, {
      ...productInput, expectedVersion: 5,
    })).rejects.toMatchObject({ status: 409 });
  }, 30_000);
});
