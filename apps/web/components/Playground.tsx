"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { EvaluationResult, Flag } from "@/lib/types";

const PRESETS = [
  {
    id: "beta",
    label: "Beta User",
    targetingKey: "beta-user-1",
    attributes: { email: "beta@example.com", plan: "beta", country: "US" },
  },
  {
    id: "enterprise",
    label: "Enterprise Admin",
    targetingKey: "ent-admin-1",
    attributes: { email: "admin@acme.test", plan: "enterprise", role: "admin", country: "US" },
  },
  {
    id: "anon",
    label: "Anonymous",
    targetingKey: "anon-1",
    attributes: { country: "US" },
  },
];

export function Playground({ envKey, flag }: { envKey: string; flag?: Flag }) {
  const [targetingKey, setTargetingKey] = useState("beta-user-1");
  const [attributes, setAttributes] = useState('{\n  "plan": "beta",\n  "country": "US"\n}');
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flagKey, setFlagKey] = useState(flag?.key ?? "new-checkout");

  const parsed = useMemo(() => {
    try {
      return JSON.parse(attributes) as Record<string, unknown>;
    } catch {
      return null;
    }
  }, [attributes]);

  const evaluate = async () => {
    setError(null);
    if (!parsed) {
      setError("Attributes must be valid JSON");
      return;
    }
    try {
      const details = await api.evaluate(envKey, flag?.key ?? flagKey, {
        targetingKey,
        ...parsed,
      });
      setResult(details);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    }
  };

  return (
    <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-3" data-testid="playground">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Live evaluation playground</h2>
        <span className="text-xs text-slate-500">{envKey}</span>
      </div>
      {!flag && (
        <input
          className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 text-sm"
          value={flagKey}
          onChange={(e) => setFlagKey(e.target.value)}
          placeholder="Flag key"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            data-testid={`preset-${preset.id}`}
            className="rounded-full border border-ink-600 px-3 py-1 text-xs text-slate-300 hover:border-accent"
            onClick={() => {
              setTargetingKey(preset.targetingKey);
              setAttributes(JSON.stringify(preset.attributes, null, 2));
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <label className="block text-xs text-slate-500">targetingKey</label>
      <input
        data-testid="playground-targeting-key"
        className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 text-sm font-mono"
        value={targetingKey}
        onChange={(e) => setTargetingKey(e.target.value)}
      />
      <label className="block text-xs text-slate-500">Attributes (JSON)</label>
      <textarea
        data-testid="playground-attributes"
        className="w-full min-h-[120px] rounded-md border border-ink-600 bg-ink-800 px-3 py-2 text-sm font-mono"
        value={attributes}
        onChange={(e) => setAttributes(e.target.value)}
      />
      <button
        type="button"
        data-testid="playground-evaluate"
        onClick={() => void evaluate()}
        className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-dim"
      >
        Evaluate
      </button>
      {error && <p className="text-sm text-rose-400">{error}</p>}
      {result && (
        <div className="rounded-lg border border-ink-700 bg-ink-950 p-3 text-sm space-y-1" data-testid="playground-result">
          <div>
            Value: <span data-testid="playground-value" className="font-mono">{String(result.value)}</span>
          </div>
          <div>
            Variant: <span data-testid="playground-variant" className="font-mono">{result.variant ?? "—"}</span>
          </div>
          <div>
            Reason: <span data-testid="playground-reason" className="font-mono">{result.reason}</span>
          </div>
          {result.explanation?.matchedRuleId && (
            <div>
              Rule: <span className="font-mono">{result.explanation.matchedRuleId}</span>
            </div>
          )}
          {result.explanation?.matchedSegments?.length ? (
            <div>
              Segments:{" "}
              <span data-testid="playground-segments" className="font-mono">
                {result.explanation.matchedSegments.join(", ")}
              </span>
            </div>
          ) : null}
          {result.explanation?.bucket !== undefined && (
            <div>
              Bucket: <span className="font-mono">{result.explanation.bucket}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
