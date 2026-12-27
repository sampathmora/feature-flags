import type { Flag, Operator, ServeConfig } from "./types";

export const OPERATOR_LABELS: Record<Operator, string> = {
  equals: "equals",
  not_equals: "does not equal",
  in: "is one of",
  not_in: "is not one of",
  contains: "contains",
  starts_with: "starts with",
  ends_with: "ends with",
  regex: "matches regex",
  gt: "is greater than",
  gte: "is greater than or equal to",
  lt: "is less than",
  lte: "is less than or equal to",
};

export function reasonLabel(reason: string, explanation?: { matchedRuleId?: string; fallthrough?: boolean }): string {
  if (reason === "DISABLED") return "Flag is off, so everyone gets the off variation";
  if (reason === "TARGETING_MATCH") {
    return explanation?.matchedRuleId
      ? `Matched targeting rule ${explanation.matchedRuleId}`
      : "Matched an individual user override";
  }
  if (reason === "SPLIT") return "Assigned by percentage rollout";
  if (reason === "DEFAULT") return "No rule matched, so the default fallthrough was used";
  if (reason === "ERROR") return "Evaluation failed";
  return reason;
}

export function targetingSummary(flag: Flag): string {
  if (!flag.enabled) return "Off for everyone";
  const parts: string[] = [];
  const overrideCount = Object.values(flag.targets ?? {}).reduce((sum, keys) => sum + keys.length, 0);
  if (overrideCount) parts.push(`${overrideCount} user override${overrideCount === 1 ? "" : "s"}`);
  if (flag.rules.length) parts.push(`${flag.rules.length} targeting rule${flag.rules.length === 1 ? "" : "s"}`);
  parts.push(`default ${serveSummary(flag.fallthrough)}`);
  return parts.join(" · ");
}

export function serveSummary(serve: ServeConfig): string {
  if (serve.type === "variation") return serve.variationKey;
  return serve.rollout.variations.map((item) => `${item.weight}% ${item.variationKey}`).join(" / ");
}

export function parseApiError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { error?: string; message?: string };
    return parsed.error || parsed.message || raw;
  } catch {
    return raw;
  }
}
