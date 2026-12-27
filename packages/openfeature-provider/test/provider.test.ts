import { OpenFeature } from "@openfeature/server-sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildServer, type BuiltServer } from "@feature-flags/api/server";
import { CustomFeatureFlagProvider } from "../src/server-provider.js";
import { CustomWebFeatureFlagProvider } from "../src/web-provider.js";

let built: BuiltServer;
let baseUrl: string;
let sdkKey: string;

beforeEach(async () => {
  built = await buildServer({ databasePath: ":memory:", logger: false });
  await built.app.listen({ port: 0, host: "127.0.0.1" });
  const address = built.app.server.address();
  if (!address || typeof address === "string") throw new Error("no address");
  baseUrl = `http://127.0.0.1:${address.port}`;
  const envs = (await built.app.inject({ method: "GET", url: "/api/v1/environments" })).json() as Array<{
    key: string;
    sdkKey: string;
  }>;
  sdkKey = envs.find((e) => e.key === "dev")!.sdkKey;
});

afterEach(async () => {
  await OpenFeature.close();
  await built.app.close();
});

describe("CustomFeatureFlagProvider", () => {
  it("evaluates boolean and string flags through the OpenFeature client", async () => {
    const provider = new CustomFeatureFlagProvider({
      sdkKey,
      baseUrl,
      pollIntervalMs: 60_000,
    });
    await OpenFeature.setProviderAndWait(provider);
    const client = OpenFeature.getClient();
    client.setContext?.({ targetingKey: "beta-user-1" });
    await OpenFeature.setContext({ targetingKey: "beta-user-1" });

    const checkout = await client.getBooleanDetails("new-checkout", false);
    expect(checkout.value).toBe(true);
    expect(checkout.reason).toBe("TARGETING_MATCH");

    const theme = await client.getStringDetails("onboarding-theme", "control", {
      targetingKey: "ent-admin-1",
      plan: "enterprise",
      role: "admin",
    });
    expect(theme.value).toBe("variant-b");
    expect(theme.variant).toBe("variant-b");
  });

  it("returns the default and FLAG_NOT_FOUND for unknown flags", async () => {
    const provider = new CustomFeatureFlagProvider({
      sdkKey,
      baseUrl,
      pollIntervalMs: 60_000,
    });
    await OpenFeature.setProviderAndWait(provider);
    const details = await OpenFeature.getClient().getBooleanDetails("does-not-exist", false);
    expect(details.value).toBe(false);
    expect(details.errorCode).toBe("FLAG_NOT_FOUND");
  });

  it("supports remote evaluation mode", async () => {
    const provider = new CustomFeatureFlagProvider({
      sdkKey,
      baseUrl,
      remoteEvaluation: true,
    });
    await OpenFeature.setProviderAndWait(provider);
    const details = await OpenFeature.getClient().getBooleanDetails("new-checkout", false, {
      targetingKey: "beta-user-1",
    });
    expect(details.value).toBe(true);
  });

  it("picks up live flag toggles from the config snapshot", async () => {
    const provider = new CustomFeatureFlagProvider({
      sdkKey,
      baseUrl,
      pollIntervalMs: 60_000,
    });
    await OpenFeature.setProviderAndWait(provider);
    await built.app.inject({
      method: "POST",
      url: "/api/v1/environments/dev/flags/new-checkout/toggle",
    });
    await provider["client"]?.refresh();
    const details = await OpenFeature.getClient().getBooleanDetails("new-checkout", true, {
      targetingKey: "beta-user-1",
    });
    expect(details.value).toBe(false);
    expect(details.reason).toBe("DISABLED");
  });
});

describe("CustomWebFeatureFlagProvider", () => {
  it("evaluates flags locally and reacts to context changes", async () => {
    const provider = new CustomWebFeatureFlagProvider({
      sdkKey,
      baseUrl,
      pollIntervalMs: 60_000,
    });
    await provider.initialize({ targetingKey: "anon-1" });
    const anonymous = provider.resolveBooleanEvaluation(
      "new-checkout",
      false,
      { targetingKey: "anon-1" },
      console,
    );
    expect(anonymous.value).toBe(false);

    await provider.onContextChange({ targetingKey: "anon-1" }, { targetingKey: "beta-user-1" });
    const beta = provider.resolveBooleanEvaluation(
      "new-checkout",
      false,
      { targetingKey: "beta-user-1" },
      console,
    );
    expect(beta.value).toBe(true);

    const theme = provider.resolveStringEvaluation(
      "onboarding-theme",
      "control",
      { targetingKey: "ent-admin-1", plan: "enterprise", role: "admin" },
      console,
    );
    expect(theme.value).toBe("variant-b");
    await provider.onClose();
  });
});
