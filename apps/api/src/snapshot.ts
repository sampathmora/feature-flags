import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { EnvironmentSnapshot } from "@feature-flags/evaluator";
import type { AppDatabase } from "./db/client.js";
import { environments, flags, segments } from "./db/schema.js";
import { flagFromRow, segmentFromRow, toEvaluatorFlag, toEvaluatorSegment } from "./mappers.js";

export function loadSnapshot(
  db: AppDatabase,
  environmentId: string,
  environmentKey: string,
  version: number,
): EnvironmentSnapshot {
  const flagRows = db.select().from(flags).where(eq(flags.environmentId, environmentId)).all();
  const segmentRows = db
    .select()
    .from(segments)
    .where(eq(segments.environmentId, environmentId))
    .all();

  return {
    environment: environmentKey,
    version,
    flags: flagRows.map((row) => toEvaluatorFlag(flagFromRow(row))),
    segments: segmentRows.map((row) => toEvaluatorSegment(segmentFromRow(row))),
  };
}

export function snapshotEtag(snapshot: EnvironmentSnapshot): string {
  const hash = createHash("sha1").update(JSON.stringify(snapshot)).digest("hex").slice(0, 16);
  return `"${snapshot.environment}-v${snapshot.version}-${hash}"`;
}

export function bumpConfigVersion(db: AppDatabase, environmentId: string): number {
  const env = db.select().from(environments).where(eq(environments.id, environmentId)).get();
  if (!env) throw new Error("Environment not found");
  const next = env.configVersion + 1;
  db.update(environments)
    .set({ configVersion: next })
    .where(eq(environments.id, environmentId))
    .run();
  return next;
}
