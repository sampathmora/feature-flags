import cors from "@fastify/cors";
import { evaluateAll, evaluateFlag, type EvaluationContext, type Flag, type Segment } from "@feature-flags/evaluator";
import { and, desc, eq } from "drizzle-orm";
import Fastify, { type FastifyInstance } from "fastify";
import { recordAudit } from "./audit.js";
import { extractSdkKey } from "./auth.js";
import { createDb, type AppDatabase, type DbHandle } from "./db/client.js";
import { auditLogs, environments, flags, segments } from "./db/schema.js";
import { getEnvironmentByKey, getEnvironmentBySdkKey, seedIfEmpty } from "./db/seed.js";
import { defaultFallthrough, defaultOffVariation, defaultVariations, normalizeFlagInput } from "./defaults.js";
import { newId, newSdkKey, nowIso } from "./ids.js";
import { flagFromRow, segmentFromRow } from "./mappers.js";
import { bumpConfigVersion, loadSnapshot, snapshotEtag } from "./snapshot.js";
import { StreamHub } from "./stream.js";

export interface BuildServerOptions {
  databasePath?: string;
  logger?: boolean;
}

export interface BuiltServer {
  app: FastifyInstance;
  db: AppDatabase;
  handle: DbHandle;
  hub: StreamHub;
}

export async function buildServer(options: BuildServerOptions = {}): Promise<BuiltServer> {
  const handle = createDb(options.databasePath ?? process.env.DATABASE_PATH ?? ":memory:");
  const { db } = handle;
  seedIfEmpty(db);
  const hub = new StreamHub();

  const app = Fastify({ logger: options.logger ?? false });
  await app.register(cors, { origin: true });

  app.get("/health", async () => ({ ok: true }));

  app.get("/api/v1/environments", async () => {
    const rows = db.select().from(environments).all();
    return rows.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      sdkKey: row.sdkKey,
      configVersion: row.configVersion,
      createdAt: row.createdAt,
    }));
  });

  app.post("/api/v1/environments", async (request, reply) => {
    const body = request.body as { key?: string; name?: string };
    if (!body?.key || !body?.name) {
      return reply.code(400).send({ error: "key and name are required" });
    }
    if (getEnvironmentByKey(db, body.key)) {
      return reply.code(409).send({ error: "Environment already exists" });
    }
    const row = {
      id: newId(),
      key: body.key,
      name: body.name,
      sdkKey: newSdkKey(body.key),
      configVersion: 1,
      createdAt: nowIso(),
    };
    db.insert(environments).values(row).run();
    return reply.code(201).send(row);
  });

  app.get("/api/v1/environments/:envKey/flags", async (request, reply) => {
    const env = requireEnv(db, (request.params as { envKey: string }).envKey, reply);
    if (!env) return;
    const rows = db.select().from(flags).where(eq(flags.environmentId, env.id)).all();
    return rows.map(flagFromRow);
  });

  app.get("/api/v1/environments/:envKey/flags/:flagKey", async (request, reply) => {
    const params = request.params as { envKey: string; flagKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(flags)
      .where(and(eq(flags.environmentId, env.id), eq(flags.key, params.flagKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Flag not found" });
    return flagFromRow(row);
  });

  app.post("/api/v1/environments/:envKey/flags", async (request, reply) => {
    const env = requireEnv(db, (request.params as { envKey: string }).envKey, reply);
    if (!env) return;
    const body = request.body as Partial<Flag> & { key?: string; type?: Flag["type"] };
    if (!body?.key || !body?.type) {
      return reply.code(400).send({ error: "key and type are required" });
    }
    const existing = db
      .select()
      .from(flags)
      .where(and(eq(flags.environmentId, env.id), eq(flags.key, body.key)))
      .get();
    if (existing) return reply.code(409).send({ error: "Flag already exists" });

    const flag = normalizeFlagInput({ ...body, key: body.key, type: body.type });
    const timestamp = nowIso();
    const row = {
      id: newId(),
      environmentId: env.id,
      key: flag.key,
      name: flag.name ?? flag.key,
      description: flag.description ?? "",
      type: flag.type,
      enabled: flag.enabled,
      variations: JSON.stringify(flag.variations.length ? flag.variations : defaultVariations(flag.type)),
      offVariation: flag.offVariation || defaultOffVariation(flag.type),
      fallthrough: JSON.stringify(flag.fallthrough ?? defaultFallthrough(flag.type)),
      targets: JSON.stringify(flag.targets ?? {}),
      rules: JSON.stringify(flag.rules ?? []),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.insert(flags).values(row).run();
    recordAudit(db, {
      environmentId: env.id,
      action: "create",
      entityType: "flag",
      entityKey: flag.key,
      summary: `Created ${flag.type} flag ${flag.key}`,
      details: flag,
    });
    publish(db, hub, env);
    return reply.code(201).send(flagFromRow(row));
  });

  app.patch("/api/v1/environments/:envKey/flags/:flagKey", async (request, reply) => {
    const params = request.params as { envKey: string; flagKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(flags)
      .where(and(eq(flags.environmentId, env.id), eq(flags.key, params.flagKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Flag not found" });

    const body = request.body as Partial<Flag>;
    const current = flagFromRow(row);
    const next = {
      name: body.name ?? current.name,
      description: body.description ?? current.description,
      enabled: body.enabled ?? current.enabled,
      variations: body.variations ?? current.variations,
      offVariation: body.offVariation ?? current.offVariation,
      fallthrough: body.fallthrough ?? current.fallthrough,
      targets: body.targets ?? current.targets,
      rules: body.rules ?? current.rules,
      updatedAt: nowIso(),
    };
    db.update(flags)
      .set({
        name: next.name ?? current.key,
        description: next.description ?? "",
        enabled: next.enabled,
        variations: JSON.stringify(next.variations),
        offVariation: next.offVariation,
        fallthrough: JSON.stringify(next.fallthrough),
        targets: JSON.stringify(next.targets),
        rules: JSON.stringify(next.rules),
        updatedAt: next.updatedAt,
      })
      .where(eq(flags.id, row.id))
      .run();

    recordAudit(db, {
      environmentId: env.id,
      action: "update",
      entityType: "flag",
      entityKey: params.flagKey,
      summary: `Updated flag ${params.flagKey}`,
      details: body,
    });
    publish(db, hub, env);
    const updated = db.select().from(flags).where(eq(flags.id, row.id)).get()!;
    return flagFromRow(updated);
  });

  app.post("/api/v1/environments/:envKey/flags/:flagKey/toggle", async (request, reply) => {
    const params = request.params as { envKey: string; flagKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(flags)
      .where(and(eq(flags.environmentId, env.id), eq(flags.key, params.flagKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Flag not found" });
    const enabled = !row.enabled;
    db.update(flags)
      .set({ enabled, updatedAt: nowIso() })
      .where(eq(flags.id, row.id))
      .run();
    recordAudit(db, {
      environmentId: env.id,
      action: "toggle",
      entityType: "flag",
      entityKey: params.flagKey,
      summary: `${enabled ? "Enabled" : "Disabled"} flag ${params.flagKey}`,
    });
    publish(db, hub, env);
    const updated = db.select().from(flags).where(eq(flags.id, row.id)).get()!;
    return flagFromRow(updated);
  });

  app.delete("/api/v1/environments/:envKey/flags/:flagKey", async (request, reply) => {
    const params = request.params as { envKey: string; flagKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(flags)
      .where(and(eq(flags.environmentId, env.id), eq(flags.key, params.flagKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Flag not found" });
    db.delete(flags).where(eq(flags.id, row.id)).run();
    recordAudit(db, {
      environmentId: env.id,
      action: "delete",
      entityType: "flag",
      entityKey: params.flagKey,
      summary: `Deleted flag ${params.flagKey}`,
    });
    publish(db, hub, env);
    return reply.code(204).send();
  });

  app.get("/api/v1/environments/:envKey/segments", async (request, reply) => {
    const env = requireEnv(db, (request.params as { envKey: string }).envKey, reply);
    if (!env) return;
    const rows = db.select().from(segments).where(eq(segments.environmentId, env.id)).all();
    return rows.map(segmentFromRow);
  });

  app.get("/api/v1/environments/:envKey/segments/:segmentKey", async (request, reply) => {
    const params = request.params as { envKey: string; segmentKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(segments)
      .where(and(eq(segments.environmentId, env.id), eq(segments.key, params.segmentKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Segment not found" });
    return segmentFromRow(row);
  });

  app.post("/api/v1/environments/:envKey/segments", async (request, reply) => {
    const env = requireEnv(db, (request.params as { envKey: string }).envKey, reply);
    if (!env) return;
    const body = request.body as Partial<Segment> & { key?: string };
    if (!body?.key) return reply.code(400).send({ error: "key is required" });
    const existing = db
      .select()
      .from(segments)
      .where(and(eq(segments.environmentId, env.id), eq(segments.key, body.key)))
      .get();
    if (existing) return reply.code(409).send({ error: "Segment already exists" });
    const timestamp = nowIso();
    const row = {
      id: newId(),
      environmentId: env.id,
      key: body.key,
      name: body.name ?? body.key,
      description: body.description ?? "",
      includedKeys: JSON.stringify(body.includedKeys ?? []),
      excludedKeys: JSON.stringify(body.excludedKeys ?? []),
      rules: JSON.stringify(body.rules ?? []),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.insert(segments).values(row).run();
    recordAudit(db, {
      environmentId: env.id,
      action: "create",
      entityType: "segment",
      entityKey: body.key,
      summary: `Created segment ${body.key}`,
      details: body,
    });
    publish(db, hub, env);
    return reply.code(201).send(segmentFromRow(row));
  });

  app.patch("/api/v1/environments/:envKey/segments/:segmentKey", async (request, reply) => {
    const params = request.params as { envKey: string; segmentKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(segments)
      .where(and(eq(segments.environmentId, env.id), eq(segments.key, params.segmentKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Segment not found" });
    const current = segmentFromRow(row);
    const body = request.body as Partial<Segment>;
    db.update(segments)
      .set({
        name: body.name ?? current.name ?? current.key,
        description: body.description ?? current.description ?? "",
        includedKeys: JSON.stringify(body.includedKeys ?? current.includedKeys),
        excludedKeys: JSON.stringify(body.excludedKeys ?? current.excludedKeys),
        rules: JSON.stringify(body.rules ?? current.rules),
        updatedAt: nowIso(),
      })
      .where(eq(segments.id, row.id))
      .run();
    recordAudit(db, {
      environmentId: env.id,
      action: "update",
      entityType: "segment",
      entityKey: params.segmentKey,
      summary: `Updated segment ${params.segmentKey}`,
      details: body,
    });
    publish(db, hub, env);
    const updated = db.select().from(segments).where(eq(segments.id, row.id)).get()!;
    return segmentFromRow(updated);
  });

  app.delete("/api/v1/environments/:envKey/segments/:segmentKey", async (request, reply) => {
    const params = request.params as { envKey: string; segmentKey: string };
    const env = requireEnv(db, params.envKey, reply);
    if (!env) return;
    const row = db
      .select()
      .from(segments)
      .where(and(eq(segments.environmentId, env.id), eq(segments.key, params.segmentKey)))
      .get();
    if (!row) return reply.code(404).send({ error: "Segment not found" });
    db.delete(segments).where(eq(segments.id, row.id)).run();
    recordAudit(db, {
      environmentId: env.id,
      action: "delete",
      entityType: "segment",
      entityKey: params.segmentKey,
      summary: `Deleted segment ${params.segmentKey}`,
    });
    publish(db, hub, env);
    return reply.code(204).send();
  });

  app.get("/api/v1/environments/:envKey/audit", async (request, reply) => {
    const env = requireEnv(db, (request.params as { envKey: string }).envKey, reply);
    if (!env) return;
    const rows = db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.environmentId, env.id))
      .orderBy(desc(auditLogs.timestamp))
      .all();
    return rows.map((row) => ({
      ...row,
      details: row.details ? JSON.parse(row.details) : null,
    }));
  });

  app.get("/api/v1/sdk/config", async (request, reply) => {
    const env = requireSdkEnv(db, request, reply);
    if (!env) return;
    const snapshot = loadSnapshot(db, env.id, env.key, env.configVersion);
    const etag = snapshotEtag(snapshot);
    reply.header("ETag", etag);
    reply.header("Cache-Control", "private, must-revalidate");
    const inm = request.headers["if-none-match"];
    if (inm && inm === etag) {
      return reply.code(304).send();
    }
    return snapshot;
  });

  app.get("/api/v1/sdk/stream", async (request, reply) => {
    const env = requireSdkEnv(db, request, reply);
    if (!env) return;

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
    });
    reply.raw.write(
      `event: snapshot\ndata: ${JSON.stringify({
        type: "snapshot",
        environment: env.key,
        version: env.configVersion,
      })}\n\n`,
    );

    const unsubscribe = hub.subscribe(env.key, reply);
    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(`: heartbeat\n\n`);
      } catch {
        clearInterval(heartbeat);
      }
    }, 15000);

    request.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.post("/api/v1/evaluate", async (request, reply) => {
    const body = request.body as {
      flagKey?: string;
      context?: EvaluationContext;
      environment?: string;
      sdkKey?: string;
    };
    const context = body.context ?? {};
    let env =
      (body.sdkKey ? getEnvironmentBySdkKey(db, body.sdkKey) : undefined) ??
      (extractSdkKey(request) ? getEnvironmentBySdkKey(db, extractSdkKey(request)!) : undefined);

    if (!env && body.environment) {
      env = getEnvironmentByKey(db, body.environment);
    }
    if (!env) {
      env = getEnvironmentByKey(db, "dev");
    }
    if (!env) return reply.code(404).send({ error: "Environment not found" });

    const snapshot = loadSnapshot(db, env.id, env.key, env.configVersion);
    if (body.flagKey) {
      const flag = snapshot.flags.find((f) => f.key === body.flagKey);
      const details = evaluateFlag({
        flag,
        flagKey: body.flagKey,
        context,
        segments: snapshot.segments,
      });
      return {
        environment: env.key,
        flagKey: body.flagKey,
        ...details,
      };
    }

    return {
      environment: env.key,
      flags: evaluateAll(snapshot.flags, snapshot.segments, context),
    };
  });

  app.addHook("onClose", async () => {
    handle.sqlite.close();
  });

  return { app, db, handle, hub };
}

function requireEnv(
  db: AppDatabase,
  envKey: string,
  reply: { code: (n: number) => { send: (b: unknown) => unknown } },
) {
  const env = getEnvironmentByKey(db, envKey);
  if (!env) {
    reply.code(404).send({ error: "Environment not found" });
    return undefined;
  }
  return env;
}

function requireSdkEnv(
  db: AppDatabase,
  request: Parameters<typeof extractSdkKey>[0],
  reply: { code: (n: number) => { send: (b: unknown) => unknown } },
) {
  const sdkKey = extractSdkKey(request);
  if (!sdkKey) {
    reply.code(401).send({ error: "Missing SDK key" });
    return undefined;
  }
  const env = getEnvironmentBySdkKey(db, sdkKey);
  if (!env) {
    reply.code(403).send({ error: "Invalid SDK key" });
    return undefined;
  }
  return env;
}

function publish(
  db: AppDatabase,
  hub: StreamHub,
  env: { id: string; key: string },
): void {
  const version = bumpConfigVersion(db, env.id);
  hub.broadcast(env.key, { type: "update", environment: env.key, version });
}
