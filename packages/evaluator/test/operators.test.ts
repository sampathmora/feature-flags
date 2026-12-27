import { describe, expect, it } from "vitest";
import { matchOperator } from "../src/index.js";

describe("attribute operators", () => {
  it("equals matches string, number, and boolean values", () => {
    expect(matchOperator("equals", "gold", ["gold"])).toBe(true);
    expect(matchOperator("equals", 42, ["42"])).toBe(true);
    expect(matchOperator("equals", true, [true])).toBe(true);
    expect(matchOperator("equals", "gold", ["silver"])).toBe(false);
  });

  it("not_equals inverts equals", () => {
    expect(matchOperator("not_equals", "gold", ["silver"])).toBe(true);
    expect(matchOperator("not_equals", "gold", ["gold"])).toBe(false);
  });

  it("in / not_in check membership", () => {
    expect(matchOperator("in", "US", ["US", "CA", "GB"])).toBe(true);
    expect(matchOperator("in", "FR", ["US", "CA"])).toBe(false);
    expect(matchOperator("not_in", "FR", ["US", "CA"])).toBe(true);
    expect(matchOperator("not_in", "US", ["US", "CA"])).toBe(false);
  });

  it("contains / starts_with / ends_with operate on strings", () => {
    expect(matchOperator("contains", "hello@example.com", ["example"])).toBe(true);
    expect(matchOperator("contains", "hello@example.com", ["acme"])).toBe(false);
    expect(matchOperator("starts_with", "admin-42", ["admin"])).toBe(true);
    expect(matchOperator("starts_with", "user-42", ["admin"])).toBe(false);
    expect(matchOperator("ends_with", "file.ts", [".ts"])).toBe(true);
    expect(matchOperator("ends_with", "file.js", [".ts"])).toBe(false);
  });

  it("regex matches patterns and rejects invalid expressions", () => {
    expect(matchOperator("regex", "user-123", ["^user-\\d+$"])).toBe(true);
    expect(matchOperator("regex", "guest", ["^user-\\d+$"])).toBe(false);
    expect(matchOperator("regex", "anything", ["[invalid"])).toBe(false);
  });

  it("numeric comparisons coerce numeric strings", () => {
    expect(matchOperator("gt", 10, [5])).toBe(true);
    expect(matchOperator("gt", "10", [5])).toBe(true);
    expect(matchOperator("gte", 5, [5])).toBe(true);
    expect(matchOperator("lt", 3, [5])).toBe(true);
    expect(matchOperator("lte", 5, [5])).toBe(true);
    expect(matchOperator("gt", 3, [5])).toBe(false);
    expect(matchOperator("lt", 9, [5])).toBe(false);
  });

  it("returns false when the attribute is missing", () => {
    expect(matchOperator("equals", undefined, ["x"])).toBe(false);
    expect(matchOperator("contains", null, ["x"])).toBe(false);
  });
});
