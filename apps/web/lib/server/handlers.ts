import {
  evaluateAll,
  evaluateFlag,
  type EvaluationContext,
  type Flag,
  type Segment,
} from "@feature-flags/evaluator";
import { defaultFallthrough, defaultOffVariation, defaultVariations, normalizeFlagInput } from "./defaults";
import { newId, newSdkKey, nowIso } from "./ids";
import {
  getStore,
  publicFlag,
  publicSegment,
  snapshotEtag,
  type EnvironmentRecord,
  type MemoryStore,
} from "./store";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-SDK-Key, If-None-Match",
  "Access-Control-Expose-Headers": "ETag",
};

export function corsPreflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function handleApiRequest(request: Request, path: string[]): Promise<Response> {
  try {
    return withCors(await dispatch(request, path));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal server error";
    return withCors(json({ error: message }, 500));
  }
}

export function handleHealth(): Response {
  return withCors(json({ ok: true }));
}

async function dispatch(request: Request, path: string[]): Promise<Response> {
  const store = getStore();
  const method = request.method.toUpperCase();

  if (path.length === 1 && path[0] === "environments") {
    if (method === "GET") return listEnvironments(store);
    if (method === "POST") return createEnvironment(store, await readJson(request));
  }

  if (path[0] === "environments" && path.length >= 3) {
    const envKey = decodeURIComponent(path[1] ?? "");
    const resource = path[2];
    if (resource === "flags") {
      return handleFlags(store, request, method, envKey, path.slice(3));
    }
    if (resource === "segments") {
      return handleSegments(store, request, method, envKey, path.slice(3));
    }
    if (resource === "audit" && path.length === 3 && method === "GET") {
      const env = requireEnv(store, envKey);
      if (env instanceof Response) return env;
      return json(
        store.listAudit(env.id).map((row) => ({
          ...row,
          details: row.details ?? null,
        })),
      );
    }
  }

  if (path[0] === "sdk" && path[1] === "config" && path.length === 2 && method === "GET") {
    return sdkConfig(store, request);
  }

  if (path[0] === "sdk" && path[1] === "stream" && path.length === 2 && method === "GET") {
    return sdkStream(store, request);
  }

  if (path.length === 1 && path[0] === "evaluate" && method === "POST") {
    return evaluate(store, request, await readJson(request));
  }

  return json({ error: "Not found" }, 404);
}

function listEnvironments(store: MemoryStore): Response {
  return json(
    store.environments.map((row) => ({
      id: row.id,
      key: row.key,
      name: row.name,
      sdkKey: row.sdkKey,
      configVersion: row.configVersion,
      createdAt: row.createdAt,
    })),
  );
}

function createEnvironment(store: MemoryStore, body: { key?: string; name?: string }): Response {
  if (!body?.key || !body?.name) {
    return json({ error: "key and name are required" }, 400);
  }
  if (store.getEnvironmentByKey(body.key)) {
    return json({ error: "Environment already exists" }, 409);
  }
  const row = {
    id: newId(),
    key: body.key,
    name: body.name,
    sdkKey: newSdkKey(body.key),
    configVersion: 1,
    createdAt: nowIso(),
  };
  store.environments.push(row);
  return json(row, 201);
}

async function handleFlags(
  store: MemoryStore,
  request: Request,
  method: string,
  envKey: string,
  rest: string[],
): Promise<Response> {
  const env = requireEnv(store, envKey);
  if (env instanceof Response) return env;

  if (rest.length === 0) {
    if (method === "GET") return json(store.listFlags(env.id).map(publicFlag));
    if (method === "POST") return createFlag(store, env, await readJson(request));
  }

  const flagKey = decodeURIComponent(rest[0] ?? "");
  if (rest.length === 1) {
    if (method === "GET") {
      const flag = store.getFlag(env.id, flagKey);
      if (!flag) return json({ error: "Flag not found" }, 404);
      return json(publicFlag(flag));
    }
    if (method === "PATCH") return updateFlag(store, env, flagKey, await readJson(request));
    if (method === "DELETE") return deleteFlag(store, env, flagKey);
  }

  if (rest.length === 2 && rest[1] === "toggle" && method === "POST") {
    return toggleFlag(store, env, flagKey);
  }

  return json({ error: "Not found" }, 404);
}

function createFlag(
  store: MemoryStore,
  env: EnvironmentRecord,
  body: Partial<Flag> & { key?: string; type?: Flag["type"] },
): Response {
  if (!body?.key || !body?.type) {
    return json({ error: "key and type are required" }, 400);
  }
  if (store.getFlag(env.id, body.key)) {
    return json({ error: "Flag already exists" }, 409);
  }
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
    variations: flag.variations.length ? flag.variations : defaultVariations(flag.type),
    offVariation: flag.offVariation || defaultOffVariation(flag.type),
    fallthrough: flag.fallthrough ?? defaultFallthrough(flag.type),
    targets: flag.targets ?? {},
    rules: flag.rules ?? [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  store.flags.push(row);
  store.recordAudit({
    environmentId: env.id,
    action: "create",
    entityType: "flag",
    entityKey: flag.key,
    summary: `Created ${flag.type} flag ${flag.key}`,
    details: flag,
  });
  store.publish(env);
  return json(publicFlag(row), 201);
}

function updateFlag(
  store: MemoryStore,
  env: EnvironmentRecord,
  flagKey: string,
  body: Partial<Flag>,
): Response {
  const row = store.getFlag(env.id, flagKey);
  if (!row) return json({ error: "Flag not found" }, 404);
  row.name = body.name ?? row.name;
  row.description = body.description ?? row.description;
  row.enabled = body.enabled ?? row.enabled;
  row.variations = body.variations ?? row.variations;
  row.offVariation = body.offVariation ?? row.offVariation;
  row.fallthrough = body.fallthrough ?? row.fallthrough;
  row.targets = body.targets ?? row.targets;
  row.rules = body.rules ?? row.rules;
  row.updatedAt = nowIso();
  store.recordAudit({
    environmentId: env.id,
    action: "update",
    entityType: "flag",
    entityKey: flagKey,
    summary: `Updated flag ${flagKey}`,
    details: body,
  });
  store.publish(env);
  return json(publicFlag(row));
}

function toggleFlag(store: MemoryStore, env: EnvironmentRecord, flagKey: string): Response {
  const row = store.getFlag(env.id, flagKey);
  if (!row) return json({ error: "Flag not found" }, 404);
  row.enabled = !row.enabled;
  row.updatedAt = nowIso();
  store.recordAudit({
    environmentId: env.id,
    action: "toggle",
    entityType: "flag",
    entityKey: flagKey,
    summary: `${row.enabled ? "Enabled" : "Disabled"} flag ${flagKey}`,
  });
  store.publish(env);
  return json(publicFlag(row));
}

function deleteFlag(store: MemoryStore, env: EnvironmentRecord, flagKey: string): Response {
  const index = store.flags.findIndex((flag) => flag.environmentId === env.id && flag.key === flagKey);
  if (index < 0) return json({ error: "Flag not found" }, 404);
  store.flags.splice(index, 1);
  store.recordAudit({
    environmentId: env.id,
    action: "delete",
    entityType: "flag",
    entityKey: flagKey,
    summary: `Deleted flag ${flagKey}`,
  });
  store.publish(env);
  return new Response(null, { status: 204 });
}

async function handleSegments(
  store: MemoryStore,
  request: Request,
  method: string,
  envKey: string,
  rest: string[],
): Promise<Response> {
  const env = requireEnv(store, envKey);
  if (env instanceof Response) return env;

  if (rest.length === 0) {
    if (method === "GET") return json(store.listSegments(env.id).map(publicSegment));
    if (method === "POST") return createSegment(store, env, await readJson(request));
  }

  const segmentKey = decodeURIComponent(rest[0] ?? "");
  if (rest.length === 1) {
    if (method === "GET") {
      const segment = store.getSegment(env.id, segmentKey);
      if (!segment) return json({ error: "Segment not found" }, 404);
      return json(publicSegment(segment));
    }
    if (method === "PATCH") return updateSegment(store, env, segmentKey, await readJson(request));
    if (method === "DELETE") return deleteSegment(store, env, segmentKey);
  }

  return json({ error: "Not found" }, 404);
}

function createSegment(
  store: MemoryStore,
  env: EnvironmentRecord,
  body: Partial<Segment> & { key?: string },
): Response {
  if (!body?.key) return json({ error: "key is required" }, 400);
  if (store.getSegment(env.id, body.key)) {
    return json({ error: "Segment already exists" }, 409);
  }
  const timestamp = nowIso();
  const row = {
    id: newId(),
    environmentId: env.id,
    key: body.key,
    name: body.name ?? body.key,
    description: body.description ?? "",
    includedKeys: body.includedKeys ?? [],
    excludedKeys: body.excludedKeys ?? [],
    rules: body.rules ?? [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  store.segments.push(row);
  store.recordAudit({
    environmentId: env.id,
    action: "create",
    entityType: "segment",
    entityKey: body.key,
    summary: `Created segment ${body.key}`,
    details: body,
  });
  store.publish(env);
  return json(publicSegment(row), 201);
}

function updateSegment(
  store: MemoryStore,
  env: EnvironmentRecord,
  segmentKey: string,
  body: Partial<Segment>,
): Response {
  const row = store.getSegment(env.id, segmentKey);
  if (!row) return json({ error: "Segment not found" }, 404);
  row.name = body.name ?? row.name ?? row.key;
  row.description = body.description ?? row.description ?? "";
  row.includedKeys = body.includedKeys ?? row.includedKeys;
  row.excludedKeys = body.excludedKeys ?? row.excludedKeys;
  row.rules = body.rules ?? row.rules;
  row.updatedAt = nowIso();
  store.recordAudit({
    environmentId: env.id,
    action: "update",
    entityType: "segment",
    entityKey: segmentKey,
    summary: `Updated segment ${segmentKey}`,
    details: body,
  });
  store.publish(env);
  return json(publicSegment(row));
}

function deleteSegment(store: MemoryStore, env: EnvironmentRecord, segmentKey: string): Response {
  const index = store.segments.findIndex(
    (segment) => segment.environmentId === env.id && segment.key === segmentKey,
  );
  if (index < 0) return json({ error: "Segment not found" }, 404);
  store.segments.splice(index, 1);
  store.recordAudit({
    environmentId: env.id,
    action: "delete",
    entityType: "segment",
    entityKey: segmentKey,
    summary: `Deleted segment ${segmentKey}`,
  });
  store.publish(env);
  return new Response(null, { status: 204 });
}

function sdkConfig(store: MemoryStore, request: Request): Response {
  const env = requireSdkEnv(store, request);
  if (env instanceof Response) return env;
  const snapshot = store.loadSnapshot(env);
  const etag = snapshotEtag(snapshot);
  const headers = {
    ETag: etag,
    "Cache-Control": "private, must-revalidate",
  };
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers });
  }
  return json(snapshot, 200, headers);
}

function sdkStream(store: MemoryStore, request: Request): Response {
  const env = requireSdkEnv(store, request);
  if (env instanceof Response) return env;

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        controller.enqueue(encoder.encode(chunk));
      };
      send(
        `event: snapshot\ndata: ${JSON.stringify({
          type: "snapshot",
          environment: env.key,
          version: env.configVersion,
        })}\n\n`,
      );
      unsubscribe = store.subscribe(env.key, (event) => {
        try {
          send(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        } catch {
          unsubscribe?.();
        }
      });
      heartbeat = setInterval(() => {
        try {
          send(`: heartbeat\n\n`);
        } catch {
          if (heartbeat) clearInterval(heartbeat);
        }
      }, 15000);
      request.signal.addEventListener("abort", () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

async function evaluate(store: MemoryStore, request: Request, body: {
  flagKey?: string;
  context?: EvaluationContext;
  environment?: string;
  sdkKey?: string;
}): Promise<Response> {
  const context = body.context ?? {};
  const headerKey = extractSdkKey(request);
  let env =
    (body.sdkKey ? store.getEnvironmentBySdkKey(body.sdkKey) : undefined) ??
    (headerKey ? store.getEnvironmentBySdkKey(headerKey) : undefined);

  if (!env && body.environment) {
    env = store.getEnvironmentByKey(body.environment);
  }
  if (!env) {
    env = store.getEnvironmentByKey("dev");
  }
  if (!env) return json({ error: "Environment not found" }, 404);

  const snapshot = store.loadSnapshot(env);
  if (body.flagKey) {
    const flag = snapshot.flags.find((item) => item.key === body.flagKey);
    const details = evaluateFlag({
      flag,
      flagKey: body.flagKey,
      context,
      segments: snapshot.segments,
    });
    return json({
      environment: env.key,
      flagKey: body.flagKey,
      ...details,
    });
  }

  return json({
    environment: env.key,
    flags: evaluateAll(snapshot.flags, snapshot.segments, context),
  });
}

function requireEnv(store: MemoryStore, envKey: string): EnvironmentRecord | Response {
  const env = store.getEnvironmentByKey(envKey);
  if (!env) return json({ error: "Environment not found" }, 404);
  return env;
}

function requireSdkEnv(store: MemoryStore, request: Request): EnvironmentRecord | Response {
  const sdkKey = extractSdkKey(request);
  if (!sdkKey) return json({ error: "Missing SDK key" }, 401);
  const env = store.getEnvironmentBySdkKey(sdkKey);
  if (!env) return json({ error: "Invalid SDK key" }, 403);
  return env;
}

function extractSdkKey(request: Request): string | undefined {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  const url = new URL(request.url);
  const query = url.searchParams.get("sdkKey");
  if (query) return query;
  const alt = request.headers.get("x-sdk-key");
  if (alt) return alt;
  return undefined;
}

async function readJson<T>(request: Request): Promise<T> {
  const text = await request.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

function json(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return Response.json(body, {
    status,
    headers: extraHeaders,
  });
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
