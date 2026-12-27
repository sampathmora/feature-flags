import { describe, expect, it } from "vitest";
import { isInSegment } from "../src/index.js";
import { segment } from "./helpers.js";

describe("segments", () => {
  it("matches explicit included keys", () => {
    const s = segment({ includedKeys: ["user-1", "user-2"] });
    expect(isInSegment(s, { targetingKey: "user-1" })).toBe(true);
    expect(isInSegment(s, { targetingKey: "user-9" })).toBe(false);
  });

  it("excluded keys take precedence over includes and rules", () => {
    const s = segment({
      includedKeys: ["user-1"],
      excludedKeys: ["user-1"],
      rules: [{ clauses: [{ attribute: "plan", operator: "equals", values: ["beta"] }] }],
    });
    expect(isInSegment(s, { targetingKey: "user-1", plan: "beta" })).toBe(false);
  });

  it("combines clauses in a rule with AND", () => {
    const s = segment({
      rules: [
        {
          clauses: [
            { attribute: "plan", operator: "equals", values: ["enterprise"] },
            { attribute: "country", operator: "in", values: ["US", "CA"] },
          ],
        },
      ],
    });
    expect(isInSegment(s, { targetingKey: "a", plan: "enterprise", country: "US" })).toBe(true);
    expect(isInSegment(s, { targetingKey: "a", plan: "enterprise", country: "FR" })).toBe(false);
    expect(isInSegment(s, { targetingKey: "a", plan: "free", country: "US" })).toBe(false);
  });

  it("combines multiple rules with OR", () => {
    const s = segment({
      rules: [
        { clauses: [{ attribute: "plan", operator: "equals", values: ["enterprise"] }] },
        { clauses: [{ attribute: "email", operator: "ends_with", values: ["@acme.test"] }] },
      ],
    });
    expect(isInSegment(s, { targetingKey: "a", plan: "enterprise" })).toBe(true);
    expect(isInSegment(s, { targetingKey: "b", email: "dev@acme.test" })).toBe(true);
    expect(isInSegment(s, { targetingKey: "c", plan: "free", email: "dev@other.test" })).toBe(
      false,
    );
  });

  it("does not match an empty segment", () => {
    expect(isInSegment(segment(), { targetingKey: "anyone" })).toBe(false);
  });
});
