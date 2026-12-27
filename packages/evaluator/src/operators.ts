import type { AttributeClause, EvaluationContext, Operator } from "./types.js";

function contextValue(context: EvaluationContext, attribute: string): unknown {
  if (attribute === "targetingKey") {
    return context.targetingKey;
  }
  return context[attribute];
}

function asString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function equalsLoose(left: unknown, right: string | number | boolean): boolean {
  if (left === right) return true;
  const ls = asString(left);
  const rs = asString(right);
  return ls !== undefined && rs !== undefined && ls === rs;
}

function compareOrdered(
  left: unknown,
  right: string | number | boolean,
  op: "gt" | "gte" | "lt" | "lte",
): boolean {
  const ln = asNumber(left);
  const rn = asNumber(right);
  if (ln !== undefined && rn !== undefined) {
    if (op === "gt") return ln > rn;
    if (op === "gte") return ln >= rn;
    if (op === "lt") return ln < rn;
    return ln <= rn;
  }
  const ls = asString(left);
  const rs = asString(right);
  if (ls === undefined || rs === undefined) return false;
  if (op === "gt") return ls > rs;
  if (op === "gte") return ls >= rs;
  if (op === "lt") return ls < rs;
  return ls <= rs;
}

export function matchOperator(
  operator: Operator,
  actual: unknown,
  values: Array<string | number | boolean>,
): boolean {
  if (values.length === 0) return false;
  const primary = values[0];

  switch (operator) {
    case "equals":
      return values.some((v) => equalsLoose(actual, v));
    case "not_equals":
      return values.every((v) => !equalsLoose(actual, v));
    case "in":
      return values.some((v) => equalsLoose(actual, v));
    case "not_in":
      return values.every((v) => !equalsLoose(actual, v));
    case "contains": {
      const haystack = asString(actual);
      if (haystack === undefined) return false;
      return values.some((v) => haystack.includes(String(v)));
    }
    case "starts_with": {
      const haystack = asString(actual);
      if (haystack === undefined) return false;
      return values.some((v) => haystack.startsWith(String(v)));
    }
    case "ends_with": {
      const haystack = asString(actual);
      if (haystack === undefined) return false;
      return values.some((v) => haystack.endsWith(String(v)));
    }
    case "regex": {
      const haystack = asString(actual);
      if (haystack === undefined) return false;
      return values.some((v) => {
        try {
          return new RegExp(String(v)).test(haystack);
        } catch {
          return false;
        }
      });
    }
    case "gt":
    case "gte":
    case "lt":
    case "lte":
      return compareOrdered(actual, primary, operator);
    default:
      return false;
  }
}

export function matchAttributeClause(
  clause: AttributeClause,
  context: EvaluationContext,
): boolean {
  const actual = contextValue(context, clause.attribute);
  return matchOperator(clause.operator, actual, clause.values);
}
