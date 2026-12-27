import { OpenFeature, ProviderEvents } from "@openfeature/server-sdk";
import { CustomFeatureFlagProvider } from "@feature-flags/openfeature-provider";

const baseUrl = process.env.FEATURE_FLAGS_URL ?? "http://localhost:4000";

async function resolveSdkKey(): Promise<string> {
  if (process.env.SDK_KEY) return process.env.SDK_KEY;
  const response = await fetch(`${baseUrl}/api/v1/environments`);
  const environments = (await response.json()) as Array<{ key: string; sdkKey: string }>;
  const dev = environments.find((env) => env.key === "dev");
  if (!dev) throw new Error("dev environment not found; is the API running?");
  return dev.sdkKey;
}

async function printEvaluations(label: string): Promise<void> {
  const client = OpenFeature.getClient();
  const checkout = await client.getBooleanDetails("new-checkout", false, {
    targetingKey: "beta-user-1",
  });
  const theme = await client.getStringDetails("onboarding-theme", "control", {
    targetingKey: "ent-admin-1",
    plan: "enterprise",
    role: "admin",
  });
  const banner = await client.getBooleanDetails("ai-assistant-banner", false, {
    targetingKey: "demo-user",
    email: "dev@featureflags.local",
  });

  console.log(`\n[${label}]`);
  console.log(`  new-checkout         value=${checkout.value} variant=${checkout.variant} reason=${checkout.reason}`);
  console.log(`  onboarding-theme     value=${theme.value} variant=${theme.variant} reason=${theme.reason}`);
  console.log(`  ai-assistant-banner  value=${banner.value} variant=${banner.variant} reason=${banner.reason}`);
}

const sdkKey = await resolveSdkKey();
const provider = new CustomFeatureFlagProvider({ sdkKey, baseUrl, pollIntervalMs: 10_000 });
await OpenFeature.setProviderAndWait(provider);

provider.events.addHandler(ProviderEvents.ConfigurationChanged, () => {
  void printEvaluations("live update");
});

await printEvaluations("initial");
console.log("\nWatching for flag changes. Toggle flags in the dashboard or API. Ctrl+C to exit.");

await new Promise(() => {
  /* keep process alive for SSE updates */
});
