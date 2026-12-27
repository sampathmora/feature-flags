import type { FastifyRequest } from "fastify";

export function extractSdkKey(request: FastifyRequest): string | undefined {
  const header = request.headers.authorization;
  if (header?.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  const query = request.query as { sdkKey?: string } | undefined;
  if (query?.sdkKey) return query.sdkKey;
  const alt = request.headers["x-sdk-key"];
  if (typeof alt === "string" && alt.length > 0) return alt;
  return undefined;
}
