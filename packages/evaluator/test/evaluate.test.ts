import { describe, expect, it } from "vitest";
import { bucketFor, evaluateFlag, sha256Hex } from "../src/index.js";
import { booleanFlag, segment, stringFlag } from "./helpers.js";

describe("sha256 bucketing", () => {
  it("matches known SHA-256 vectors", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("is deterministic for the same flag and targeting key", () => {
    const a = bucketFor("new-checkout", "user-42");
    const b = bucketFor("new-checkout", "user-42");
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(100_000);
  });

  it("changes when the flag key or targeting key changes", () => {
    expect(bucketFor("flag-a", "user-1")).not.toBe(bucketFor("flag-b", "user-1"));
  });
});

describe("flag evaluation order", () => {
  it("returns FLAG_NOT_FOUND when the flag is missing", () => {
    const result = evaluateFlag({
      flag: undefined,
      flagKey: "missing",
      context: { targetingKey: "u1" },
      defaultValue: false,
      expectedType: "boolean",
    });
    expect(result.errorCode).toBe("FLAG_NOT_FOUND");
    expect(result.value).toBe(false);
    expect(result.reason).toBe("ERROR");
  });

  it("returns TYPE_MISMATCH when the requested type differs", () => {
    const result = evaluateFlag({
      flag: booleanFlag(),
      flagKey: "new-checkout",
      context: {},
      defaultValue: "fallback",
      expectedType: "string",
    });
    expect(result.errorCode).toBe("TYPE_MISMATCH");
    expect(result.value).toBe("fallback");
  });

  it("serves the off variation when the kill switch is disabled", () => {
    const flag = booleanFlag({
      enabled: false,
      fallthrough: { type: "variation", variationKey: "on" },
    });
    const result = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "anyone" },
    });
    expect(result.value).toBe(false);
    expect(result.variant).toBe("off");
    expect(result.reason).toBe("DISABLED");
  });

  it("honors individual user overrides before rules", () => {
    const flag = booleanFlag({
      targets: { on: ["vip-user"] },
      rules: [
        {
          id: "everyone-off",
          clauses: [{ type: "attribute", attribute: "plan", operator: "equals", values: ["free"] }],
          serve: { type: "variation", variationKey: "off" },
        },
      ],
      fallthrough: { type: "variation", variationKey: "off" },
    });
    const result = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "vip-user", plan: "free" },
    });
    expect(result.value).toBe(true);
    expect(result.reason).toBe("TARGETING_MATCH");
    expect(result.explanation?.matchedTargetVariation).toBe("on");
  });

  it("evaluates ordered targeting rules and stops at the first match", () => {
    const flag = stringFlag({
      rules: [
        {
          id: "rule-enterprise",
          clauses: [
            { type: "attribute", attribute: "plan", operator: "equals", values: ["enterprise"] },
          ],
          serve: { type: "variation", variationKey: "variant-a" },
        },
        {
          id: "rule-beta",
          clauses: [{ type: "attribute", attribute: "plan", operator: "equals", values: ["beta"] }],
          serve: { type: "variation", variationKey: "variant-b" },
        },
      ],
    });
    const enterprise = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "u1", plan: "enterprise" },
    });
    expect(enterprise.variant).toBe("variant-a");
    expect(enterprise.reason).toBe("TARGETING_MATCH");
    expect(enterprise.explanation?.matchedRuleId).toBe("rule-enterprise");

    const beta = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "u2", plan: "beta" },
    });
    expect(beta.variant).toBe("variant-b");
  });

  it("matches in_segment and not_in_segment clauses", () => {
    const beta = segment({
      key: "beta-testers",
      includedKeys: ["beta-user"],
    });
    const flag = booleanFlag({
      rules: [
        {
          id: "in-beta",
          clauses: [{ type: "in_segment", segmentKey: "beta-testers" }],
          serve: { type: "variation", variationKey: "on" },
        },
      ],
    });
    const hit = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "beta-user" },
      segments: [beta],
    });
    expect(hit.value).toBe(true);
    expect(hit.explanation?.matchedSegments).toContain("beta-testers");

    const miss = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "other" },
      segments: [beta],
    });
    expect(miss.value).toBe(false);
    expect(miss.reason).toBe("DEFAULT");

    const inverted = booleanFlag({
      rules: [
        {
          id: "not-beta",
          clauses: [{ type: "not_in_segment", segmentKey: "beta-testers" }],
          serve: { type: "variation", variationKey: "on" },
        },
      ],
    });
    const outside = evaluateFlag({
      flag: inverted,
      flagKey: inverted.key,
      context: { targetingKey: "other" },
      segments: [beta],
    });
    expect(outside.value).toBe(true);
  });

  it("serves fallthrough DEFAULT when no rule matches", () => {
    const flag = booleanFlag({
      fallthrough: { type: "variation", variationKey: "on" },
    });
    const result = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "nobody" },
    });
    expect(result.value).toBe(true);
    expect(result.reason).toBe("DEFAULT");
  });
});

describe("percentage rollouts", () => {
  it("is sticky for the same targeting key", () => {
    const flag = booleanFlag({
      fallthrough: {
        type: "rollout",
        rollout: {
          variations: [
            { variationKey: "on", weight: 50 },
            { variationKey: "off", weight: 50 },
          ],
        },
      },
    });
    const first = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "sticky-user" },
    });
    const second = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "sticky-user" },
    });
    expect(first.variant).toBe(second.variant);
    expect(first.reason).toBe("SPLIT");
    expect(first.explanation?.bucket).toBe(second.explanation?.bucket);
  });

  it("distributes traffic roughly according to weights", () => {
    const flag = booleanFlag({
      fallthrough: {
        type: "rollout",
        rollout: {
          variations: [
            { variationKey: "on", weight: 30 },
            { variationKey: "off", weight: 70 },
          ],
        },
      },
    });
    let onCount = 0;
    const n = 4000;
    for (let i = 0; i < n; i += 1) {
      const result = evaluateFlag({
        flag,
        flagKey: flag.key,
        context: { targetingKey: `user-${i}` },
      });
      if (result.variant === "on") onCount += 1;
    }
    const ratio = onCount / n;
    expect(ratio).toBeGreaterThan(0.25);
    expect(ratio).toBeLessThan(0.35);
  });

  it("uses SPLIT for a matching rule rollout", () => {
    const flag = stringFlag({
      rules: [
        {
          id: "roll",
          clauses: [{ type: "attribute", attribute: "country", operator: "equals", values: ["US"] }],
          serve: {
            type: "rollout",
            rollout: {
              variations: [
                { variationKey: "variant-a", weight: 100 },
                { variationKey: "variant-b", weight: 0 },
              ],
            },
          },
        },
      ],
    });
    const result = evaluateFlag({
      flag,
      flagKey: flag.key,
      context: { targetingKey: "u1", country: "US" },
    });
    expect(result.reason).toBe("SPLIT");
    expect(result.variant).toBe("variant-a");
  });
});
