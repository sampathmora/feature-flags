import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/**
 * SQLite schema kept deliberately portable: text/integer columns and JSON
 * payloads so a Postgres dialect swap is a driver + column-type change.
 */
export const environments = sqliteTable("environments", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  sdkKey: text("sdk_key").notNull().unique(),
  configVersion: integer("config_version").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const flags = sqliteTable(
  "flags",
  {
    id: text("id").primaryKey(),
    environmentId: text("environment_id").notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    type: text("type").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    variations: text("variations").notNull(),
    offVariation: text("off_variation").notNull(),
    fallthrough: text("fallthrough").notNull(),
    targets: text("targets").notNull(),
    rules: text("rules").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("flags_env_key").on(table.environmentId, table.key)],
);

export const segments = sqliteTable(
  "segments",
  {
    id: text("id").primaryKey(),
    environmentId: text("environment_id").notNull(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    includedKeys: text("included_keys").notNull(),
    excludedKeys: text("excluded_keys").notNull(),
    rules: text("rules").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("segments_env_key").on(table.environmentId, table.key)],
);

export const auditLogs = sqliteTable("audit_logs", {
  id: text("id").primaryKey(),
  environmentId: text("environment_id").notNull(),
  timestamp: text("timestamp").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityKey: text("entity_key").notNull(),
  summary: text("summary").notNull(),
  details: text("details"),
});
