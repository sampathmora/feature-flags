import type { Flag, Segment, ServeConfig, TargetingRule, Variation } from "@feature-flags/evaluator";
import type { flags, segments } from "./db/schema.js";

type FlagRow = typeof flags.$inferSelect;
type SegmentRow = typeof segments.$inferSelect;

export function flagFromRow(row: FlagRow): Flag & {
  id: string;
  createdAt: string;
  updatedAt: string;
} {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    type: row.type as Flag["type"],
    enabled: Boolean(row.enabled),
    variations: JSON.parse(row.variations) as Variation[],
    offVariation: row.offVariation,
    fallthrough: JSON.parse(row.fallthrough) as ServeConfig,
    targets: JSON.parse(row.targets) as Record<string, string[]>,
    rules: JSON.parse(row.rules) as TargetingRule[],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function segmentFromRow(row: SegmentRow): Segment & {
  id: string;
  createdAt: string;
  updatedAt: string;
} {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    includedKeys: JSON.parse(row.includedKeys) as string[],
    excludedKeys: JSON.parse(row.excludedKeys) as string[],
    rules: JSON.parse(row.rules) as Segment["rules"],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toEvaluatorFlag(flag: Flag): Flag {
  return {
    key: flag.key,
    name: flag.name,
    description: flag.description,
    type: flag.type,
    enabled: flag.enabled,
    variations: flag.variations,
    offVariation: flag.offVariation,
    fallthrough: flag.fallthrough,
    targets: flag.targets,
    rules: flag.rules,
  };
}

export function toEvaluatorSegment(segment: Segment): Segment {
  return {
    key: segment.key,
    name: segment.name,
    description: segment.description,
    includedKeys: segment.includedKeys,
    excludedKeys: segment.excludedKeys,
    rules: segment.rules,
  };
}
