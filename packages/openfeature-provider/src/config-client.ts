import type { EnvironmentSnapshot } from "@feature-flags/evaluator";

export interface ConfigClientOptions {
  baseUrl: string;
  sdkKey: string;
  pollIntervalMs?: number;
  fetchImpl?: typeof fetch;
  onUpdate?: (snapshot: EnvironmentSnapshot) => void;
  onError?: (error: unknown) => void;
}

export class ConfigClient {
  private snapshot: EnvironmentSnapshot | undefined;
  private etag: string | undefined;
  private pollTimer: ReturnType<typeof setInterval> | undefined;
  private abort: AbortController | undefined;
  private closed = false;
  private reconnectAttempt = 0;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: ConfigClientOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  getSnapshot(): EnvironmentSnapshot | undefined {
    return this.snapshot;
  }

  async start(): Promise<EnvironmentSnapshot> {
    this.closed = false;
    const snapshot = await this.refresh();
    this.connectStream();
    const interval = this.options.pollIntervalMs ?? 30_000;
    this.pollTimer = setInterval(() => {
      void this.refresh().catch((error) => this.options.onError?.(error));
    }, interval);
    return snapshot;
  }

  async refresh(): Promise<EnvironmentSnapshot> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.options.sdkKey}`,
    };
    if (this.etag) headers["if-none-match"] = this.etag;

    const response = await this.fetchImpl(`${trimSlash(this.options.baseUrl)}/api/v1/sdk/config`, {
      headers,
    });

    if (response.status === 304 && this.snapshot) {
      return this.snapshot;
    }
    if (!response.ok) {
      throw new Error(`Failed to fetch SDK config: ${response.status}`);
    }
    const snapshot = (await response.json()) as EnvironmentSnapshot;
    this.snapshot = snapshot;
    this.etag = response.headers.get("etag") ?? undefined;
    this.options.onUpdate?.(snapshot);
    return snapshot;
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.abort?.abort();
  }

  private connectStream(): void {
    if (this.closed) return;
    this.abort?.abort();
    this.abort = new AbortController();
    void this.readStream(this.abort.signal);
  }

  private async readStream(signal: AbortSignal): Promise<void> {
    try {
      const response = await this.fetchImpl(`${trimSlash(this.options.baseUrl)}/api/v1/sdk/stream`, {
        headers: {
          authorization: `Bearer ${this.options.sdkKey}`,
          accept: "text/event-stream",
        },
        signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(`SSE connection failed: ${response.status}`);
      }
      this.reconnectAttempt = 0;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (!this.closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          if (part.includes("event: update") || part.includes("event: snapshot")) {
            await this.refresh();
          }
        }
      }
      if (!this.closed) this.scheduleReconnect();
    } catch (error) {
      if (this.closed || (error instanceof Error && error.name === "AbortError")) return;
      this.options.onError?.(error);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.closed) return;
    this.reconnectAttempt += 1;
    const delay = Math.min(10_000, 500 * 2 ** Math.min(this.reconnectAttempt, 4));
    setTimeout(() => this.connectStream(), delay);
  }
}

function trimSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}
