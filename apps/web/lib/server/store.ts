import type { EnvironmentSnapshot, Flag, Segment } from "@feature-flags/evaluator";
import { createHash } from "node:crypto";
import { newId, newSdkKey, nowIso } from "./ids";
import { ENVIRONMENTS, SAMPLE_FLAGS, SAMPLE_SEGMENTS } from "./seed";

export interface EnvironmentRecord {
  id: string;
  key: string;
  name: string;
  sdkKey: string;
  configVersion: number;
  createdAt: string;
}

export interface FlagRecord extends Flag {
  id: string;
  environmentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SegmentRecord extends Segment {
  id: string;
  environmentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditRecord {
  id: string;
  environmentId: string;
  timestamp: string;
  action: string;
  entityType: string;
  entityKey: string;
  summary: string;
  details: unknown;
}

export interface StreamEvent {
  type: "snapshot" | "update" | "heartbeat";
  environment: string;
  version: number;
}

type StreamListener = (event: StreamEvent) => void;

export class MemoryStore {
  environments: EnvironmentRecord[] = [];
  flags: FlagRecord[] = [];
  segments: SegmentRecord[] = [];
  auditLogs: AuditRecord[] = [];
  private readonly subscribers = new Map<string, Set<StreamListener>>();

  constructor() {
    this.seed();
  }

  seed(): void {
    if (this.environments.length > 0) return;
    const createdAt = nowIso();
    for (const env of ENVIRONMENTS) {
      const envId = newId();
      this.environments.push({
        id: envId,
        key: env.key,
        name: env.name,
        sdkKey: newSdkKey(env.key),
        configVersion: 1,
        createdAt,
      });
      for (const segment of SAMPLE_SEGMENTS) {
        this.segments.push({
          id: newId(),
          environmentId: envId,
          key: segment.key,
          name: segment.name ?? segment.key,
          description: segment.description ?? "",
          includedKeys: [...segment.includedKeys],
          excludedKeys: [...segment.excludedKeys],
          rules: structuredClone(segment.rules),
          createdAt,
          updatedAt: createdAt,
        });
      }
      for (const flag of SAMPLE_FLAGS) {
        this.flags.push({
          id: newId(),
          environmentId: envId,
          key: flag.key,
          name: flag.name ?? flag.key,
          description: flag.description ?? "",
          type: flag.type,
          enabled: flag.enabled,
          variations: structuredClone(flag.variations),
          offVariation: flag.offVariation,
          fallthrough: structuredClone(flag.fallthrough),
          targets: structuredClone(flag.targets),
          rules: structuredClone(flag.rules),
          createdAt,
          updatedAt: createdAt,
        });
      }
    }
  }

  getEnvironmentByKey(envKey: string): EnvironmentRecord | undefined {
    return this.environments.find((env) => env.key === envKey);
  }

  getEnvironmentBySdkKey(sdkKey: string): EnvironmentRecord | undefined {
    return this.environments.find((env) => env.sdkKey === sdkKey);
  }

  listFlags(environmentId: string): FlagRecord[] {
    return this.flags.filter((flag) => flag.environmentId === environmentId);
  }

  getFlag(environmentId: string, flagKey: string): FlagRecord | undefined {
    return this.flags.find((flag) => flag.environmentId === environmentId && flag.key === flagKey);
  }

  listSegments(environmentId: string): SegmentRecord[] {
    return this.segments.filter((segment) => segment.environmentId === environmentId);
  }

  getSegment(environmentId: string, segmentKey: string): SegmentRecord | undefined {
    return this.segments.find(
      (segment) => segment.environmentId === environmentId && segment.key === segmentKey,
    );
  }

  listAudit(environmentId: string): AuditRecord[] {
    return this.auditLogs
      .filter((row) => row.environmentId === environmentId)
      .sort((a, b) => (a.timestamp < b.timestamp ? 1 : a.timestamp > b.timestamp ? -1 : 0));
  }

  recordAudit(input: {
    environmentId: string;
    action: string;
    entityType: string;
    entityKey: string;
    summary: string;
    details?: unknown;
  }): void {
    this.auditLogs.push({
      id: newId(),
      environmentId: input.environmentId,
      timestamp: nowIso(),
      action: input.action,
      entityType: input.entityType,
      entityKey: input.entityKey,
      summary: input.summary,
      details: input.details === undefined ? null : input.details,
    });
  }

  bumpConfigVersion(environmentId: string): number {
    const env = this.environments.find((row) => row.id === environmentId);
    if (!env) throw new Error("Environment not found");
    env.configVersion += 1;
    return env.configVersion;
  }

  loadSnapshot(env: EnvironmentRecord): EnvironmentSnapshot {
    return {
      environment: env.key,
      version: env.configVersion,
      flags: this.listFlags(env.id).map(toEvaluatorFlag),
      segments: this.listSegments(env.id).map(toEvaluatorSegment),
    };
  }

  subscribe(environmentKey: string, listener: StreamListener): () => void {
    const set = this.subscribers.get(environmentKey) ?? new Set<StreamListener>();
    set.add(listener);
    this.subscribers.set(environmentKey, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.subscribers.delete(environmentKey);
    };
  }

  publish(env: EnvironmentRecord): void {
    const version = this.bumpConfigVersion(env.id);
    const event: StreamEvent = { type: "update", environment: env.key, version };
    const set = this.subscribers.get(env.key);
    if (!set) return;
    for (const listener of set) {
      try {
        listener(event);
      } catch {
        set.delete(listener);
      }
    }
  }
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

export function publicFlag(flag: FlagRecord) {
  return {
    id: flag.id,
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
    createdAt: flag.createdAt,
    updatedAt: flag.updatedAt,
  };
}

export function publicSegment(segment: SegmentRecord) {
  return {
    id: segment.id,
    key: segment.key,
    name: segment.name,
    description: segment.description,
    includedKeys: segment.includedKeys,
    excludedKeys: segment.excludedKeys,
    rules: segment.rules,
    createdAt: segment.createdAt,
    updatedAt: segment.updatedAt,
  };
}

export function snapshotEtag(snapshot: EnvironmentSnapshot): string {
  const hash = createHash("sha1").update(JSON.stringify(snapshot)).digest("hex").slice(0, 16);
  return `"${snapshot.environment}-v${snapshot.version}-${hash}"`;
}

const globalStore = globalThis as typeof globalThis & { __featureFlagsMemoryStore?: MemoryStore };

export function getStore(): MemoryStore {
  if (!globalStore.__featureFlagsMemoryStore) {
    globalStore.__featureFlagsMemoryStore = new MemoryStore();
  }
  return globalStore.__featureFlagsMemoryStore;
}
