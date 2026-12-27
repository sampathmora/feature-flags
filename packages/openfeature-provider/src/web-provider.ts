import type {
  EvaluationContext,
  JsonValue,
  Logger,
  Provider,
  ResolutionDetails,
} from "@openfeature/web-sdk";
import { OpenFeatureEventEmitter, ProviderEvents } from "@openfeature/web-sdk";
import type { EnvironmentSnapshot } from "@feature-flags/evaluator";
import { ConfigClient } from "./config-client.js";
import { resolveFromSnapshot, toEvalContext, toProviderDetails } from "./resolve.js";

export interface CustomWebFeatureFlagProviderOptions {
  sdkKey: string;
  baseUrl?: string;
  pollIntervalMs?: number;
  fetchImpl?: typeof fetch;
}

export class CustomWebFeatureFlagProvider implements Provider {
  readonly metadata = { name: "CustomWebFeatureFlagProvider" } as const;
  readonly runsOn = "client" as const;
  readonly events = new OpenFeatureEventEmitter();

  private client: ConfigClient | undefined;
  private snapshot: EnvironmentSnapshot | undefined;
  private context: EvaluationContext = {};
  private readonly baseUrl: string;

  constructor(private readonly options: CustomWebFeatureFlagProviderOptions) {
    this.baseUrl = (options.baseUrl ?? "http://localhost:4000").replace(/\/$/, "");
  }

  async initialize(context?: EvaluationContext): Promise<void> {
    this.context = context ?? {};
    this.client = new ConfigClient({
      baseUrl: this.baseUrl,
      sdkKey: this.options.sdkKey,
      pollIntervalMs: this.options.pollIntervalMs ?? 15_000,
      fetchImpl: this.options.fetchImpl ?? fetch,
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

  async onContextChange(_oldContext: EvaluationContext, newContext: EvaluationContext): Promise<void> {
    this.context = newContext;
    this.events.emit(ProviderEvents.ConfigurationChanged);
  }

  resolveBooleanEvaluation(
    flagKey: string,
    defaultValue: boolean,
    context: EvaluationContext,
    _logger: Logger,
  ): ResolutionDetails<boolean> {
    return toProviderDetails<boolean, ResolutionDetails<boolean>>(
      resolveFromSnapshot(
        this.snapshot,
        flagKey,
        defaultValue,
        toEvalContext({ ...this.context, ...context }),
        "boolean",
      ),
    );
  }

  resolveStringEvaluation(
    flagKey: string,
    defaultValue: string,
    context: EvaluationContext,
    _logger: Logger,
  ): ResolutionDetails<string> {
    return toProviderDetails<string, ResolutionDetails<string>>(
      resolveFromSnapshot(
        this.snapshot,
        flagKey,
        defaultValue,
        toEvalContext({ ...this.context, ...context }),
        "string",
      ),
    );
  }

  resolveNumberEvaluation(
    _flagKey: string,
    defaultValue: number,
    _context: EvaluationContext,
    _logger: Logger,
  ): ResolutionDetails<number> {
    return {
      value: defaultValue,
      reason: "ERROR",
      errorCode: "TYPE_MISMATCH" as ResolutionDetails<number>["errorCode"],
      errorMessage: "Numeric flags are not supported",
    };
  }

  resolveObjectEvaluation<T extends JsonValue>(
    _flagKey: string,
    defaultValue: T,
    _context: EvaluationContext,
    _logger: Logger,
  ): ResolutionDetails<T> {
    return {
      value: defaultValue,
      reason: "ERROR",
      errorCode: "TYPE_MISMATCH" as ResolutionDetails<T>["errorCode"],
      errorMessage: "Object flags are not supported",
    };
  }
}
