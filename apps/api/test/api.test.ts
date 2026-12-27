import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildServer, type BuiltServer } from "../src/server.js";

let built: BuiltServer;

beforeEach(async () => {
  built = await buildServer({ databasePath: ":memory:", logger: false });
  await built.app.ready();
});

afterEach(async () => {
  await built.app.close();
});

async function sdkKeyFor(env = "dev"): Promise<string> {
  const res = await built.app.inject({ method: "GET", url: "/api/v1/environments" });
  const envs = res.json() as Array<{ key: string; sdkKey: string }>;
  const match = envs.find((e) => e.key === env);
  if (!match) throw new Error("missing env");
  return match.sdkKey;
}

describe("admin API", () => {
  it("seeds environments, flags, and segments", async () => {
    const envs = await built.app.inject({ method: "GET", url: "/api/v1/environments" });
    expect(envs.statusCode).toBe(200);
    const body = envs.json() as Array<{ key: string }>;
    expect(body.map((e) => e.key).sort()).toEqual(["dev", "prod", "staging"]);

    const flags = await built.app.inject({ method: "GET", url: "/api/v1/environments/dev/flags" });
    const flagKeys = (flags.json() as Array<{ key: string }>).map((f) => f.key);
    expect(flagKeys).toEqual(expect.arrayContaining(["new-checkout", "onboarding-theme", "ai-assistant-banner"]));

    const segs = await built.app.inject({ method: "GET", url: "/api/v1/environments/dev/segments" });
    const segKeys = (segs.json() as Array<{ key: string }>).map((s) => s.key);
    expect(segKeys).toEqual(expect.arrayContaining(["beta-testers", "enterprise-customers"]));
  });

  it("creates, updates, toggles, and deletes a flag with audit entries", async () => {
    const created = await built.app.inject({
      method: "POST",
      url: "/api/v1/environments/dev/flags",
      payload: { key: "payments-v2", type: "boolean", name: "Payments v2" },
    });
    expect(created.statusCode).toBe(201);

    const patched = await built.app.inject({
      method: "PATCH",
      url: "/api/v1/environments/dev/flags/payments-v2",
      payload: { description: "Updated" },
    });
    expect(patched.json().description).toBe("Updated");

    const toggled = await built.app.inject({
      method: "POST",
      url: "/api/v1/environments/dev/flags/payments-v2/toggle",
    });
    expect(toggled.json().enabled).toBe(false);

    const audit = await built.app.inject({ method: "GET", url: "/api/v1/environments/dev/audit" });
    const actions = (audit.json() as Array<{ action: string; entityKey: string }>)
      .filter((row) => row.entityKey === "payments-v2")
      .map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(["create", "update", "toggle"]));

    const deleted = await built.app.inject({
      method: "DELETE",
      url: "/api/v1/environments/dev/flags/payments-v2",
    });
    expect(deleted.statusCode).toBe(204);
  });

  it("creates, updates, and deletes a segment", async () => {
    const created = await built.app.inject({
      method: "POST",
      url: "/api/v1/environments/dev/segments",
      payload: {
        key: "internal-staff",
        name: "Internal staff",
        includedKeys: ["staff-1"],
        excludedKeys: [],
        rules: [],
      },
    });
    expect(created.statusCode).toBe(201);

    const patched = await built.app.inject({
      method: "PATCH",
      url: "/api/v1/environments/dev/segments/internal-staff",
      payload: { includedKeys: ["staff-1", "staff-2"] },
    });
    expect(patched.json().includedKeys).toEqual(["staff-1", "staff-2"]);

    const deleted = await built.app.inject({
      method: "DELETE",
      url: "/api/v1/environments/dev/segments/internal-staff",
    });
    expect(deleted.statusCode).toBe(204);
  });
});

describe("SDK API", () => {
  it("rejects missing or invalid SDK keys", async () => {
    const missing = await built.app.inject({ method: "GET", url: "/api/v1/sdk/config" });
    expect(missing.statusCode).toBe(401);
    const invalid = await built.app.inject({
      method: "GET",
      url: "/api/v1/sdk/config",
      headers: { authorization: "Bearer nope" },
    });
    expect(invalid.statusCode).toBe(403);
  });

  it("returns a snapshot and honors If-None-Match with 304", async () => {
    const sdkKey = await sdkKeyFor("dev");
    const first = await built.app.inject({
      method: "GET",
      url: "/api/v1/sdk/config",
      headers: { authorization: `Bearer ${sdkKey}` },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().flags.length).toBeGreaterThan(0);
    const etag = first.headers.etag as string;
    expect(etag).toBeTruthy();

    const second = await built.app.inject({
      method: "GET",
      url: "/api/v1/sdk/config",
      headers: { authorization: `Bearer ${sdkKey}`, "if-none-match": etag },
    });
    expect(second.statusCode).toBe(304);
  });

  it("broadcasts SSE updates when a flag changes", async () => {
    const sdkKey = await sdkKeyFor("dev");
    await built.app.listen({ port: 0, host: "127.0.0.1" });
    const address = built.app.server.address();
    if (!address || typeof address === "string") throw new Error("no port");
    const url = `http://127.0.0.1:${address.port}/api/v1/sdk/stream`;

    const received: string[] = [];
    const controller = new AbortController();
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${sdkKey}` },
      signal: controller.signal,
    });
    expect(response.ok).toBe(true);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();

    const readLoop = (async () => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received.push(decoder.decode(value));
        if (received.join("").includes("event: update")) break;
      }
    })();

    await new Promise((r) => setTimeout(r, 50));
    await built.app.inject({
      method: "POST",
      url: "/api/v1/environments/dev/flags/new-checkout/toggle",
    });

    await Promise.race([
      readLoop,
      new Promise((_, reject) => setTimeout(() => reject(new Error("SSE timeout")), 5000)),
    ]);
    controller.abort();
    expect(received.join("")).toContain("event: update");
  });
});

describe("evaluate API", () => {
  it("evaluates a flag for a matching beta user", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/api/v1/evaluate",
      payload: {
        environment: "dev",
        flagKey: "new-checkout",
        context: { targetingKey: "beta-user-1" },
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.value).toBe(true);
    expect(body.reason).toBe("TARGETING_MATCH");
    expect(body.explanation.matchedSegments).toContain("beta-testers");
  });

  it("evaluates all flags when flagKey is omitted", async () => {
    const res = await built.app.inject({
      method: "POST",
      url: "/api/v1/evaluate",
      payload: {
        environment: "dev",
        context: { targetingKey: "anon-1" },
      },
    });
    expect(res.json().flags["new-checkout"]).toBeTruthy();
    expect(res.json().flags["onboarding-theme"]).toBeTruthy();
  });
});
