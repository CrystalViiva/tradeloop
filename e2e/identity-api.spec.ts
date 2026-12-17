import { expect, request as playwrightRequest, test } from "@playwright/test";

test("authenticated business routes scope reads and updates to each account", async () => {
  const first = await playwrightRequest.newContext({ baseURL: "http://localhost:3000" });
  const second = await playwrightRequest.newContext({ baseURL: "http://localhost:3000" });
  const nonce = crypto.randomUUID();
  const signUp = async (context: typeof first, prefix: string) => context.post("/api/auth/sign-up/email", {
    data: {
      name: prefix,
      email: prefix.toLowerCase().replaceAll(" ", ".") + "." + nonce + "@example.test",
      password: "playwright-test-password-2026",
      role: "operator",
      platformRole: "operator",
      isOperator: true,
    },
  });

  try {
    const anonymousDetail = await first.get("/api/operator/businesses/00000000-0000-4000-8000-000000000000");
    expect(anonymousDetail.status()).toBe(401);
    expect((await first.get("/api/operator/catalogue/terms")).status()).toBe(401);
    const anonymousHistory = await first.get("/api/operator/businesses/00000000-0000-4000-8000-000000000000/verification");
    expect(anonymousHistory.status()).toBe(401);

    const firstSignup = await signUp(first, "Buyer One");
    expect(firstSignup.status()).toBe(200);
    const firstSession = await first.get("/api/auth/get-session");
    expect((await firstSession.json()).user.email).toContain(nonce);

    const created = await first.post("/api/businesses", { data: {
      name: "First Test Buyer",
      category: "Retail",
      contactName: "Buyer One",
      email: "buyer-one@example.test",
      phone: "+2348012345678",
      state: "Lagos",
      cityLga: "Ikeja",
      address: "15 Test Street, Ikeja",
      businessRole: "buyer",
    } });
    expect(created.status()).toBe(201);
    const businessId = (await created.json()).business.id as string;
    const ordinaryOperatorDetail = await first.get("/api/operator/businesses/" + businessId);
    expect(ordinaryOperatorDetail.status()).toBe(403);
    expect(await ordinaryOperatorDetail.json()).toEqual({ error: "Operator access is required." });
    expect((await first.get("/api/operator/catalogue/terms")).status()).toBe(403);
    const forbiddenTermCreate = await first.post("/api/operator/catalogue/terms", { data: { kind: "unit", code: "FORBIDDEN", label: "Forbidden" } });
    expect(forbiddenTermCreate.status()).toBe(403);
    const ordinaryReviewHistory = await first.get("/api/operator/businesses/" + businessId + "/verification");
    expect(ordinaryReviewHistory.status()).toBe(403);
    const updated = await first.patch("/api/businesses/" + businessId, { data: { category: "Retail updated" } });
    expect(updated.status()).toBe(200);

    const secondSignup = await signUp(second, "Buyer Two");
    expect(secondSignup.status()).toBe(200);
    const crossBusinessRead = await second.get("/api/businesses/" + businessId);
    expect(crossBusinessRead.status()).toBe(404);
    const crossBusinessUpdate = await second.patch("/api/businesses/" + businessId, { data: { category: "Unauthorized" } });
    expect(crossBusinessUpdate.status()).toBe(404);
    const forgedOperator = await second.get("/api/operator/businesses");
    expect(forgedOperator.status()).toBe(403);
  } finally {
    await first.dispose();
    await second.dispose();
  }
});
