export type {
  AttributeClause,
  AttributeValue,
  EnvironmentSnapshot,
  ErrorCode,
  EvaluationContext,
  EvaluationExplanation,
  EvaluationReason,
  Flag,
  FlagMetadata,
  FlagType,
  FlagValue,
  Operator,
  ResolutionDetails,
  Rollout,
  Segment,
  SegmentRule,
  ServeConfig,
  TargetingClause,
  TargetingRule,
  Variation,
  WeightedVariation,
} from "./types.js";
export { BUCKET_COUNT } from "./types.js";
export { evaluateAll, evaluateFlag, snapshotIndex } from "./evaluate.js";
export type { EvaluateOptions } from "./evaluate.js";
export { isInSegment, indexSegments, findSegment } from "./segments.js";
export { matchAttributeClause, matchOperator } from "./operators.js";
export { bucketFor, sha256Hex, sha256Bytes } from "./sha256.js";
