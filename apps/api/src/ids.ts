import { randomBytes, randomUUID } from "node:crypto";

export function newId(): string {
  return randomUUID();
}

export function newSdkKey(envKey: string): string {
  return `sdk-${envKey}-${randomBytes(16).toString("hex")}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
