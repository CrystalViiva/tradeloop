import { afterEach, describe, expect, it, vi } from "vitest";
import { DashboardRequestError, requestDashboardJson } from "@/app/dashboard-api";

afterEach(() => vi.unstubAllGlobals());

const isBusinesses = (value: unknown): value is { businesses: unknown[] } =>
  typeof value === "object" && value !== null && "businesses" in value && Array.isArray(value.businesses);

describe("dashboard API response handling", () => {
  it("accepts successful empty data as a valid empty state", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ businesses: [] })));
    await expect(requestDashboardJson("/api/businesses", {}, isBusinesses)).resolves.toEqual({ businesses: [] });
  });

  it.each([
    [401, "authentication", "Your session has expired"],
    [403, "authorization", "Operator access is required"],
    [400, "validation", "Enter a valid address"],
    [500, "server", "The service is temporarily unavailable"],
  ] as const)("surfaces HTTP %s as a %s failure", async (status, kind, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      error: status === 403 ? "Operator access is required." : undefined,
      issues: status === 400 ? [{ message: "Enter a valid address." }] : undefined,
    }, { status })));
    await expect(requestDashboardJson("/api/businesses", {}, isBusinesses))
      .rejects.toMatchObject({ kind, message: expect.stringContaining(message), status });
  });

  it("distinguishes an unreadable successful response from an empty result", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("not json", { status: 200 })));
    await expect(requestDashboardJson("/api/businesses", {}, isBusinesses))
      .rejects.toMatchObject({ kind: "invalid", status: 200 });
  });

  it("rejects a successful response with an unexpected shape", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ unexpected: [] })));
    await expect(requestDashboardJson("/api/businesses", {}, isBusinesses))
      .rejects.toMatchObject({ kind: "invalid", message: expect.stringContaining("unexpected format") });
  });

  it("surfaces network failures with a retryable connection message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(requestDashboardJson("/api/businesses", {}, isBusinesses))
      .rejects.toBeInstanceOf(DashboardRequestError);
    await expect(requestDashboardJson("/api/businesses", {}, isBusinesses))
      .rejects.toMatchObject({ kind: "network", message: expect.stringContaining("network") });
  });
});
