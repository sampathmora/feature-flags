import type {
  EvaluationContext,
  JsonValue,
  Logger,
  Provider,
  ResolutionDetails,
} from "@openfeature/server-sdk";
import { OpenFeatureEventEmitter, ProviderEvents } from "@openfeature/server-sdk";
import type { EnvironmentSnapshot } from "@feature-flags/evaluator";
import { ConfigClient } from "./config-client.js";
import { resolveFromSnapshot, toEvalContext, toProviderDetails } from "./resolve.js";

export interface CustomFeatureFlagProviderOptions {
  sdkKey: string;
  baseUrl?: string;
  /** When true, evaluate via POST /api/v1/evaluate instead of local snapshot evaluation. */
  remoteEvaluation?: boolean;
  pollIntervalMs?: number;
  fetchImpl?: typeof fetch;
}

export class CustomFeatureFlagProvider implements Provider {
  readonly metadata = { name: "CustomFeatureFlagProvider" } as const;
  readonly runsOn = "server" as const;
  readonly events = new OpenFeatureEventEmitter();

  private client: ConfigClient | undefined;
  private snapshot: EnvironmentSnapshot | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly baseUrl: string;

  constructor(private readonly options: CustomFeatureFlagProviderOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.baseUrl = (options.baseUrl ?? "http://localhost:4000").replace(/\/$/, "");
  }

  async initialize(_context?: EvaluationContext): Promise<void> {
    if (this.options.remoteEvaluation) {
      return;
    }
    this.client = new ConfigClient({
      baseUrl: this.baseUrl,
      sdkKey: this.options.sdkKey,
      pollIntervalMs: this.options.pollIntervalMs,
      fetchImpl: this.fetchImpl,
      onUpdate: (snapshot) => {
        const first = !this.snapshot;
        this.snapshot = snapshot;
        if (!first) {
          this.events.emit(ProviderEvents.ConfigurationChanged);
        }
      },
    });
    this.snapshot = await this.client.start();
  }

  async onClose(): Promise<void> {
    await this.client?.close();
  }

  async resolveBooleanEvaluation(
    flagKey: string,
    defaultValue: boolean,
    context: EvaluationContext,
    _logger: Logger,
  ): Promise<ResolutionDetails<boolean>> {
    return this.resolve(flagKey, defaultValue, context, "boolean");
  }

  async resolveStringEvaluation(
    flagKey: string,
    defaultValue: string,
    context: EvaluationContext,
    _logger: Logger,
  ): Promise<ResolutionDetails<string>> {
    return this.resolve(flagKey, defaultValue, context, "string");
  }

  async resolveNumberEvaluation(
    _flagKey: string,
    defaultValue: number,
    _context: EvaluationContext,
    _logger: Logger,
  ): Promise<ResolutionDetails<number>> {
    return {
      value: defaultValue,
      reason: "ERROR",
      errorCode: "TYPE_MISMATCH" as ResolutionDetails<number>["errorCode"],
      errorMessage: "Numeric flags are not supported",
    };
  }

  async resolveObjectEvaluation<T extends JsonValue>(
    _flagKey: string,
    defaultValue: T,
    _context: EvaluationContext,
    _logger: Logger,
  ): Promise<ResolutionDetails<T>> {
    return {
      value: defaultValue,
      reason: "ERROR",
      errorCode: "TYPE_MISMATCH" as ResolutionDetails<T>["errorCode"],
      errorMessage: "Object flags are not supported",
    };
  }

  private async resolve<T extends boolean | string>(
    flagKey: string,
    defaultValue: T,
    context: EvaluationContext,
    expectedType: "boolean" | "string",
  ): Promise<ResolutionDetails<T>> {
    if (this.options.remoteEvaluation) {
      return this.resolveRemote(flagKey, defaultValue, context);
    }
    return toProviderDetails<T, ResolutionDetails<T>>(
      resolveFromSnapshot(
        this.snapshot,
        flagKey,
        defaultValue,
        toEvalContext(context),
        expectedType,
      ),
    );
  }

  private async resolveRemote<T extends boolean | string>(
    flagKey: string,
    defaultValue: T,
    context: EvaluationContext,
  ): Promise<ResolutionDetails<T>> {
    const response = await this.fetchImpl(`${this.baseUrl}/api/v1/evaluate`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.options.sdkKey}`,
      },
      body: JSON.stringify({ flagKey, context, sdkKey: this.options.sdkKey }),
    });
    if (!response.ok) {
      return {
        value: defaultValue,
        reason: "ERROR",
        errorCode: "GENERAL" as ResolutionDetails<T>["errorCode"],
        errorMessage: `Remote evaluation failed: ${response.status}`,
      };
    }
    const body = (await response.json()) as {
      value: T;
      variant?: string;
      reason?: string;
      flagMetadata?: ResolutionDetails<T>["flagMetadata"];
      errorCode?: string;
      errorMessage?: string;
    };
    if (body.errorCode) {
      return toProviderDetails<T, ResolutionDetails<T>>({
        value: defaultValue,
        variant: body.variant,
        reason: body.reason ?? "ERROR",
        flagMetadata: body.flagMetadata,
        errorCode: body.errorCode,
        errorMessage: body.errorMessage,
      });
    }
    return toProviderDetails<T, ResolutionDetails<T>>({
      value: body.value,
      variant: body.variant,
      reason: body.reason ?? "UNKNOWN",
      flagMetadata: body.flagMetadata,
      errorCode: body.errorCode,
      errorMessage: body.errorMessage,
    });
  }
}
