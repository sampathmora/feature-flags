const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (init?.body !== undefined) {
    headers["content-type"] = "application/json";
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new Error("Could not reach the flag API. Check that the API is running and retry.");
  }
  if (!response.ok) {
    const text = await response.text();
    let message = text || `Request failed: ${response.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: string; message?: string };
      message = parsed.error || parsed.message || message;
    } catch {
      /* keep raw text */
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  url: API_URL,
  environments: () => request<import("./types").Environment[]>("/api/v1/environments"),
  flags: (env: string) => request<import("./types").Flag[]>(`/api/v1/environments/${env}/flags`),
  flag: (env: string, key: string) =>
    request<import("./types").Flag>(`/api/v1/environments/${env}/flags/${key}`),
  createFlag: (env: string, body: unknown) =>
    request<import("./types").Flag>(`/api/v1/environments/${env}/flags`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateFlag: (env: string, key: string, body: unknown) =>
    request<import("./types").Flag>(`/api/v1/environments/${env}/flags/${key}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  toggleFlag: (env: string, key: string) =>
    request<import("./types").Flag>(`/api/v1/environments/${env}/flags/${key}/toggle`, {
      method: "POST",
    }),
  deleteFlag: (env: string, key: string) =>
    request<void>(`/api/v1/environments/${env}/flags/${key}`, { method: "DELETE" }),
  segments: (env: string) =>
    request<import("./types").Segment[]>(`/api/v1/environments/${env}/segments`),
  createSegment: (env: string, body: unknown) =>
    request<import("./types").Segment>(`/api/v1/environments/${env}/segments`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  updateSegment: (env: string, key: string, body: unknown) =>
    request<import("./types").Segment>(`/api/v1/environments/${env}/segments/${key}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteSegment: (env: string, key: string) =>
    request<void>(`/api/v1/environments/${env}/segments/${key}`, { method: "DELETE" }),
  audit: (env: string) =>
    request<import("./types").AuditEntry[]>(`/api/v1/environments/${env}/audit`),
  evaluate: (env: string, flagKey: string, context: unknown) =>
    request<import("./types").EvaluationResult>("/api/v1/evaluate", {
      method: "POST",
      body: JSON.stringify({ environment: env, flagKey, context }),
    }),
};
