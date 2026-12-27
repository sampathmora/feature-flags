import type { AppDatabase } from "./db/client.js";
import { auditLogs } from "./db/schema.js";
import { newId, nowIso } from "./ids.js";

export function recordAudit(
  db: AppDatabase,
  input: {
    environmentId: string;
    action: string;
    entityType: string;
    entityKey: string;
    summary: string;
    details?: unknown;
  },
): void {
  db.insert(auditLogs)
    .values({
      id: newId(),
      environmentId: input.environmentId,
      timestamp: nowIso(),
      action: input.action,
      entityType: input.entityType,
      entityKey: input.entityKey,
      summary: input.summary,
      details: input.details === undefined ? null : JSON.stringify(input.details),
    })
    .run();
}
