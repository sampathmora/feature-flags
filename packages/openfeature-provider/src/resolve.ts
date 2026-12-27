import {
  evaluateFlag,
  snapshotIndex,
  type EnvironmentSnapshot,
  type EvaluationContext,
  type FlagType,
  type FlagValue,
  type ResolutionDetails,
} from "@feature-flags/evaluator";

export function resolveFromSnapshot<T extends FlagValue>(
  snapshot: EnvironmentSnapshot | undefined,
  flagKey: string,
  defaultValue: T,
  context: EvaluationContext,
  expectedType: FlagType,
): ResolutionDetails<T> {
  if (!snapshot) {
    return {
      value: defaultValue,
      reason: "ERROR",
      errorCode: "PROVIDER_NOT_READY",
      errorMessage: "Provider has not loaded a configuration snapshot",
    };
  }
  const indexed = snapshotIndex(snapshot);
  const details = evaluateFlag({
    flag: indexed.flags.get(flagKey),
    flagKey,
    context,
    segments: indexed.segments,
    expectedType,
    defaultValue,
  });
  if (details.errorCode) {
    return { ...details, value: defaultValue };
  }
  return details as ResolutionDetails<T>;
}

export function toEvalContext(context: {
  targetingKey?: string;
  [key: string]: unknown;
}): EvaluationContext {
  return { ...context, targetingKey: context.targetingKey };
}

/** Cast evaluator details into the OpenFeature ResolutionDetails shape. */
export function toProviderDetails<T extends FlagValue, R>(details: ResolutionDetails<T>): R {
  return {
    value: details.value,
    variant: details.variant,
    reason: details.reason,
    flagMetadata: details.flagMetadata,
    errorCode: details.errorCode,
    errorMessage: details.errorMessage,
  } as R;
}
