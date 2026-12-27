export type FlagType = "boolean" | "string";

export type FlagValue = boolean | string;

export type AttributeValue = string | number | boolean | null | undefined;

export interface EvaluationContext {
  targetingKey?: string;
  [key: string]: AttributeValue | AttributeValue[] | Record<string, unknown> | unknown;
}

export type Operator =
  | "equals"
  | "not_equals"
  | "in"
  | "not_in"
  | "contains"
  | "starts_with"
  | "ends_with"
  | "regex"
  | "gt"
  | "gte"
  | "lt"
  | "lte";

export interface AttributeClause {
  attribute: string;
  operator: Operator;
  values: Array<string | number | boolean>;
}

export interface SegmentRule {
  id?: string;
  clauses: AttributeClause[];
}

export interface Segment {
  key: string;
  name?: string;
  description?: string;
  includedKeys: string[];
  excludedKeys: string[];
  rules: SegmentRule[];
}

export interface Variation {
  key: string;
  value: FlagValue;
  name?: string;
  description?: string;
}

export interface WeightedVariation {
  variationKey: string;
  /** Weight in percent. Weights in a rollout should sum to 100. */
  weight: number;
}

export interface Rollout {
  variations: WeightedVariation[];
}

export type ServeConfig =
  | { type: "variation"; variationKey: string }
  | { type: "rollout"; rollout: Rollout };

export type TargetingClause =
  | {
      type: "attribute";
      attribute: string;
      operator: Operator;
      values: Array<string | number | boolean>;
    }
  | { type: "in_segment"; segmentKey: string }
  | { type: "not_in_segment"; segmentKey: string };

export interface TargetingRule {
  id: string;
  description?: string;
  clauses: TargetingClause[];
  serve: ServeConfig;
}

export interface Flag {
  key: string;
  name?: string;
  description?: string;
  type: FlagType;
  enabled: boolean;
  variations: Variation[];
  offVariation: string;
  fallthrough: ServeConfig;
  /** Map of variation key → targeting keys that receive that variation. */
  targets: Record<string, string[]>;
  rules: TargetingRule[];
}

export interface FlagMetadata {
  [key: string]: string | number | boolean;
}

export type EvaluationReason =
  | "DISABLED"
  | "TARGETING_MATCH"
  | "SPLIT"
  | "DEFAULT"
  | "ERROR"
  | "UNKNOWN"
  | "STATIC";

export type ErrorCode =
  | "FLAG_NOT_FOUND"
  | "TYPE_MISMATCH"
  | "PARSE_ERROR"
  | "GENERAL"
  | "TARGETING_KEY_MISSING"
  | "INVALID_CONTEXT";

export interface EvaluationExplanation {
  matchedRuleId?: string;
  matchedRuleIndex?: number;
  matchedSegments?: string[];
  matchedTargetVariation?: string;
  bucket?: number;
  fallthrough?: boolean;
}

export interface ResolutionDetails<T extends FlagValue = FlagValue> {
  value: T;
  variant?: string;
  reason: EvaluationReason | string;
  flagMetadata?: FlagMetadata;
  errorCode?: ErrorCode | string;
  errorMessage?: string;
  explanation?: EvaluationExplanation;
}

export interface EnvironmentSnapshot {
  environment: string;
  version: number;
  flags: Flag[];
  segments: Segment[];
}

export const BUCKET_COUNT = 100_000;
