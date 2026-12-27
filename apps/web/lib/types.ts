export type FlagType = "boolean" | "string";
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

export interface Variation {
  key: string;
  value: boolean | string;
  name?: string;
}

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
  id?: string;
  key: string;
  name?: string;
  description?: string;
  includedKeys: string[];
  excludedKeys: string[];
  rules: SegmentRule[];
}

export type TargetingClause =
  | {
      type: "attribute";
      attribute: string;
      operator: Operator;
      values: Array<string | number | boolean>;
    }
  | { type: "in_segment"; segmentKey: string }
  | { type: "not_in_segment"; segmentKey: string };

export type ServeConfig =
  | { type: "variation"; variationKey: string }
  | {
      type: "rollout";
      rollout: { variations: Array<{ variationKey: string; weight: number }> };
    };

export interface TargetingRule {
  id: string;
  description?: string;
  clauses: TargetingClause[];
  serve: ServeConfig;
}

export interface Flag {
  id?: string;
  key: string;
  name?: string;
  description?: string;
  type: FlagType;
  enabled: boolean;
  variations: Variation[];
  offVariation: string;
  fallthrough: ServeConfig;
  targets: Record<string, string[]>;
  rules: TargetingRule[];
}

export interface Environment {
  id: string;
  key: string;
  name: string;
  sdkKey: string;
  configVersion: number;
}

export interface EvaluationResult {
  value: boolean | string;
  variant?: string;
  reason: string;
  errorCode?: string;
  errorMessage?: string;
  explanation?: {
    matchedRuleId?: string;
    matchedRuleIndex?: number;
    matchedSegments?: string[];
    matchedTargetVariation?: string;
    bucket?: number;
    fallthrough?: boolean;
  };
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: string;
  entityType: string;
  entityKey: string;
  summary: string;
}
