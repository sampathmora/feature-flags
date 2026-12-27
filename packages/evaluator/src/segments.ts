import { matchAttributeClause } from "./operators.js";
import type { EvaluationContext, Segment } from "./types.js";

/**
 * Segment membership:
 * 1. Explicit excludes always win.
 * 2. Explicit includes match next.
 * 3. Attribute rules: clauses AND within a rule, rules OR across the segment.
 */
export function isInSegment(segment: Segment, context: EvaluationContext): boolean {
  const key = context.targetingKey;
  if (key && segment.excludedKeys.includes(key)) {
    return false;
  }
  if (key && segment.includedKeys.includes(key)) {
    return true;
  }
  if (!segment.rules.length) {
    return false;
  }
  return segment.rules.some(
    (rule) =>
      rule.clauses.length > 0 &&
      rule.clauses.every((clause) => matchAttributeClause(clause, context)),
  );
}

export function findSegment(
  segments: Segment[] | Map<string, Segment>,
  key: string,
): Segment | undefined {
  if (segments instanceof Map) return segments.get(key);
  return segments.find((s) => s.key === key);
}

export function indexSegments(segments: Segment[]): Map<string, Segment> {
  return new Map(segments.map((segment) => [segment.key, segment]));
}
