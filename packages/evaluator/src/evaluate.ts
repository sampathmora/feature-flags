import { bucketFor } from "./sha256.js";
import { matchAttributeClause } from "./operators.js";
import { findSegment, indexSegments, isInSegment } from "./segments.js";
import type {
  ErrorCode,
  EvaluationContext,
  EvaluationExplanation,
  Flag,
  FlagType,
  FlagValue,
  ResolutionDetails,
  Segment,
  ServeConfig,
  TargetingClause,
  TargetingRule,
  Variation,
} from "./types.js";
import { BUCKET_COUNT } from "./types.js";

export interface EvaluateOptions {
  flag: Flag | undefined;
  flagKey: string;
  context: EvaluationContext;
  segments?: Segment[] | Map<string, Segment>;
  expectedType?: FlagType;
  defaultValue?: FlagValue;
}

function variationByKey(flag: Flag, key: string): Variation | undefined {
  return flag.variations.find((v) => v.key === key);
}

function errorResult<T extends FlagValue>(
  defaultValue: T,
  errorCode: ErrorCode,
  errorMessage: string,
  flag?: Flag,
): ResolutionDetails<T> {
  return {
    value: defaultValue,
    reason: "ERROR",
    errorCode,
    errorMessage,
    flagMetadata: flag
      ? { flagKey: flag.key, flagType: flag.type }
      : undefined,
  };
}

function success<T extends FlagValue>(
  flag: Flag,
  variation: Variation,
  reason: string,
  explanation?: EvaluationExplanation,
): ResolutionDetails<T> {
  return {
    value: variation.value as T,
    variant: variation.key,
    reason,
    flagMetadata: {
      flagKey: flag.key,
      flagType: flag.type,
    },
    explanation,
  };
}

function matchTargetingClause(
  clause: TargetingClause,
  context: EvaluationContext,
  segments: Map<string, Segment>,
  matchedSegments: string[],
): boolean {
  if (clause.type === "attribute") {
    return matchAttributeClause(
      {
        attribute: clause.attribute,
        operator: clause.operator,
        values: clause.values,
      },
      context,
    );
  }

  const segment = findSegment(segments, clause.segmentKey);
  const member = segment ? isInSegment(segment, context) : false;
  if (clause.type === "in_segment") {
    if (member) matchedSegments.push(clause.segmentKey);
    return member;
  }
  if (member) matchedSegments.push(clause.segmentKey);
  return !member;
}

function matchRule(
  rule: TargetingRule,
  context: EvaluationContext,
  segments: Map<string, Segment>,
): { matched: boolean; segments: string[] } {
  const matchedSegments: string[] = [];
  if (!rule.clauses.length) {
    return { matched: false, segments: matchedSegments };
  }
  const matched = rule.clauses.every((clause) =>
    matchTargetingClause(clause, context, segments, matchedSegments),
  );
  return { matched, segments: matchedSegments };
}

function serveRollout(
  flag: Flag,
  serve: Extract<ServeConfig, { type: "rollout" }>,
  context: EvaluationContext,
): { variation: Variation; bucket: number } | { error: string } {
  const targetingKey = context.targetingKey ?? "";
  const bucket = bucketFor(flag.key, targetingKey);
  const totalWeight = serve.rollout.variations.reduce((sum, v) => sum + v.weight, 0);
  if (totalWeight <= 0) {
    return { error: "Rollout weights must sum to a positive number" };
  }

  // Map 0-100000 buckets onto the configured percentage weights.
  const scaled = (bucket / BUCKET_COUNT) * totalWeight;
  let cumulative = 0;
  for (const entry of serve.rollout.variations) {
    cumulative += entry.weight;
    if (scaled < cumulative) {
      const variation = variationByKey(flag, entry.variationKey);
      if (!variation) {
        return { error: `Unknown variation "${entry.variationKey}" in rollout` };
      }
      return { variation, bucket };
    }
  }

  const last = serve.rollout.variations[serve.rollout.variations.length - 1];
  const variation = variationByKey(flag, last.variationKey);
  if (!variation) {
    return { error: `Unknown variation "${last.variationKey}" in rollout` };
  }
  return { variation, bucket };
}

function serveConfig(
  flag: Flag,
  serve: ServeConfig,
  context: EvaluationContext,
  splitReason: "SPLIT",
  fixedReason: string,
  explanation: EvaluationExplanation,
): ResolutionDetails {
  if (serve.type === "variation") {
    const variation = variationByKey(flag, serve.variationKey);
    if (!variation) {
      return errorResult(
        flag.variations[0]?.value ?? false,
        "GENERAL",
        `Unknown variation "${serve.variationKey}"`,
        flag,
      );
    }
    return success(flag, variation, fixedReason, explanation);
  }

  const rolled = serveRollout(flag, serve, context);
  if ("error" in rolled) {
    return errorResult(flag.variations[0]?.value ?? false, "GENERAL", rolled.error, flag);
  }
  return success(flag, rolled.variation, splitReason, {
    ...explanation,
    bucket: rolled.bucket,
  });
}

function findIndividualTarget(flag: Flag, targetingKey: string | undefined): string | undefined {
  if (!targetingKey) return undefined;
  for (const [variationKey, keys] of Object.entries(flag.targets ?? {})) {
    if (keys.includes(targetingKey)) {
      return variationKey;
    }
  }
  return undefined;
}

export function evaluateFlag(options: EvaluateOptions): ResolutionDetails {
  const { flag, flagKey, context, expectedType, defaultValue } = options;
  const fallback = (defaultValue ?? (expectedType === "string" ? "" : false)) as FlagValue;

  if (!flag) {
    return errorResult(fallback, "FLAG_NOT_FOUND", `Flag "${flagKey}" was not found`);
  }

  if (expectedType && flag.type !== expectedType) {
    return errorResult(
      fallback,
      "TYPE_MISMATCH",
      `Flag "${flag.key}" is of type ${flag.type}, expected ${expectedType}`,
      flag,
    );
  }

  const segments = options.segments
    ? options.segments instanceof Map
      ? options.segments
      : indexSegments(options.segments)
    : new Map<string, Segment>();

  // 1. Kill switch
  if (!flag.enabled) {
    const off = variationByKey(flag, flag.offVariation);
    if (!off) {
      return errorResult(
        fallback,
        "GENERAL",
        `Off variation "${flag.offVariation}" is not defined`,
        flag,
      );
    }
    return success(flag, off, "DISABLED");
  }

  // 2. Individual user overrides
  const targeted = findIndividualTarget(flag, context.targetingKey);
  if (targeted) {
    const variation = variationByKey(flag, targeted);
    if (!variation) {
      return errorResult(
        fallback,
        "GENERAL",
        `Targeted variation "${targeted}" is not defined`,
        flag,
      );
    }
    return success(flag, variation, "TARGETING_MATCH", {
      matchedTargetVariation: targeted,
    });
  }

  // 3. Ordered targeting rules
  for (let i = 0; i < flag.rules.length; i += 1) {
    const rule = flag.rules[i];
    const result = matchRule(rule, context, segments);
    if (!result.matched) continue;
    return serveConfig(flag, rule.serve, context, "SPLIT", "TARGETING_MATCH", {
      matchedRuleId: rule.id,
      matchedRuleIndex: i,
      matchedSegments: result.segments,
    });
  }

  // 4. Default fallthrough
  return serveConfig(flag, flag.fallthrough, context, "SPLIT", "DEFAULT", {
    fallthrough: true,
  });
}

export function evaluateAll(
  flags: Flag[],
  segments: Segment[],
  context: EvaluationContext,
): Record<string, ResolutionDetails> {
  const indexed = indexSegments(segments);
  const out: Record<string, ResolutionDetails> = {};
  for (const flag of flags) {
    out[flag.key] = evaluateFlag({
      flag,
      flagKey: flag.key,
      context,
      segments: indexed,
    });
  }
  return out;
}

export function snapshotIndex(snapshot: { flags: Flag[]; segments: Segment[] }): {
  flags: Map<string, Flag>;
  segments: Map<string, Segment>;
} {
  return {
    flags: new Map(snapshot.flags.map((flag) => [flag.key, flag])),
    segments: indexSegments(snapshot.segments),
  };
}
