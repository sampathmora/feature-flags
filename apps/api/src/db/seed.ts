import type { Flag, Segment } from "@feature-flags/evaluator";
import { eq } from "drizzle-orm";
import type { AppDatabase } from "./client.js";
import { environments, flags, segments } from "./schema.js";
import { newId, newSdkKey, nowIso } from "../ids.js";

const SAMPLE_SEGMENTS: Array<Omit<Segment, never>> = [
  {
    key: "beta-testers",
    name: "Beta testers",
    description: "Users enrolled in the beta program",
    includedKeys: ["beta-user-1", "beta-user-2"],
    excludedKeys: [],
    rules: [
      {
        id: "beta-plan",
        clauses: [{ attribute: "plan", operator: "equals", values: ["beta"] }],
      },
    ],
  },
  {
    key: "enterprise-customers",
    name: "Enterprise customers",
    description: "Paying enterprise accounts and admins",
    includedKeys: ["ent-admin-1"],
    excludedKeys: ["blocked-user"],
    rules: [
      {
        id: "enterprise-plan",
        clauses: [
          { attribute: "plan", operator: "equals", values: ["enterprise"] },
          { attribute: "role", operator: "in", values: ["admin", "owner"] },
        ],
      },
    ],
  },
];

const SAMPLE_FLAGS: Flag[] = [
  {
    key: "new-checkout",
    name: "New checkout",
    description: "Roll out the redesigned checkout flow",
    type: "boolean",
    enabled: true,
    variations: [
      { key: "on", value: true, name: "Enabled" },
      { key: "off", value: false, name: "Disabled" },
    ],
    offVariation: "off",
    fallthrough: { type: "variation", variationKey: "off" },
    targets: { on: ["qa-checkout"] },
    rules: [
      {
        id: "beta-checkout",
        description: "Beta testers get the new checkout",
        clauses: [{ type: "in_segment", segmentKey: "beta-testers" }],
        serve: { type: "variation", variationKey: "on" },
      },
    ],
  },
  {
    key: "onboarding-theme",
    name: "Onboarding theme",
    description: "Named variations for the onboarding experiment",
    type: "string",
    enabled: true,
    variations: [
      { key: "control", value: "control", name: "Control" },
      { key: "variant-a", value: "variant-a", name: "Variant A" },
      { key: "variant-b", value: "variant-b", name: "Variant B" },
    ],
    offVariation: "control",
    fallthrough: {
      type: "rollout",
      rollout: {
        variations: [
          { variationKey: "control", weight: 34 },
          { variationKey: "variant-a", weight: 33 },
          { variationKey: "variant-b", weight: 33 },
        ],
      },
    },
    targets: { "variant-a": ["theme-preview"] },
    rules: [
      {
        id: "enterprise-theme",
        description: "Enterprise admins see variant B",
        clauses: [{ type: "in_segment", segmentKey: "enterprise-customers" }],
        serve: { type: "variation", variationKey: "variant-b" },
      },
    ],
  },
  {
    key: "ai-assistant-banner",
    name: "AI assistant banner",
    description: "Show the assistant announcement banner",
    type: "boolean",
    enabled: true,
    variations: [
      { key: "on", value: true, name: "Show" },
      { key: "off", value: false, name: "Hide" },
    ],
    offVariation: "off",
    fallthrough: {
      type: "rollout",
      rollout: {
        variations: [
          { variationKey: "on", weight: 25 },
          { variationKey: "off", weight: 75 },
        ],
      },
    },
    targets: {},
    rules: [
      {
        id: "internal-banner",
        clauses: [
          {
            type: "attribute",
            attribute: "email",
            operator: "ends_with",
            values: ["@featureflags.local"],
          },
        ],
        serve: { type: "variation", variationKey: "on" },
      },
    ],
  },
];

const ENVIRONMENTS = [
  { key: "dev", name: "Development" },
  { key: "staging", name: "Staging" },
  { key: "prod", name: "Production" },
];

export function seedIfEmpty(db: AppDatabase): void {
  const existing = db.select().from(environments).all();
  if (existing.length > 0) return;

  const createdAt = nowIso();
  for (const env of ENVIRONMENTS) {
    const envId = newId();
    db.insert(environments)
      .values({
        id: envId,
        key: env.key,
        name: env.name,
        sdkKey: newSdkKey(env.key),
        configVersion: 1,
        createdAt,
      })
      .run();

    for (const segment of SAMPLE_SEGMENTS) {
      db.insert(segments)
        .values({
          id: newId(),
          environmentId: envId,
          key: segment.key,
          name: segment.name ?? segment.key,
          description: segment.description ?? "",
          includedKeys: JSON.stringify(segment.includedKeys),
          excludedKeys: JSON.stringify(segment.excludedKeys),
          rules: JSON.stringify(segment.rules),
          createdAt,
          updatedAt: createdAt,
        })
        .run();
    }

    for (const flag of SAMPLE_FLAGS) {
      db.insert(flags)
        .values({
          id: newId(),
          environmentId: envId,
          key: flag.key,
          name: flag.name ?? flag.key,
          description: flag.description ?? "",
          type: flag.type,
          enabled: flag.enabled,
          variations: JSON.stringify(flag.variations),
          offVariation: flag.offVariation,
          fallthrough: JSON.stringify(flag.fallthrough),
          targets: JSON.stringify(flag.targets),
          rules: JSON.stringify(flag.rules),
          createdAt,
          updatedAt: createdAt,
        })
        .run();
    }
  }
}

export function getEnvironmentByKey(db: AppDatabase, envKey: string) {
  return db.select().from(environments).where(eq(environments.key, envKey)).get();
}

export function getEnvironmentBySdkKey(db: AppDatabase, sdkKey: string) {
  return db.select().from(environments).where(eq(environments.sdkKey, sdkKey)).get();
}
