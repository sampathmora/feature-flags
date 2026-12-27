"use client";

import { evaluateFlag } from "@feature-flags/evaluator";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { reasonLabel } from "@/lib/copy";
import type { EvaluationResult, Flag, Segment } from "@/lib/types";
import { Button } from "./ui/Button";
import { Field, Input, Textarea } from "./ui/Field";
import { Select } from "./ui/Select";

const PRESETS = [
  {
    id: "beta",
    label: "Beta User",
    hint: "beta-user-1 is in beta-testers",
    targetingKey: "beta-user-1",
    attributes: { email: "beta@example.com", plan: "beta", country: "US" },
  },
  {
    id: "enterprise",
    label: "Enterprise Admin",
    hint: "ent-admin-1 is in enterprise-customers",
    targetingKey: "ent-admin-1",
    attributes: { email: "admin@acme.test", plan: "enterprise", role: "admin", country: "US" },
  },
  {
    id: "anon",
    label: "Anonymous",
    hint: "anon-1 has no segment membership",
    targetingKey: "anon-1",
    attributes: { country: "US" },
  },
];

type AttrRow = { key: string; value: string };

function rowsFromObject(value: Record<string, unknown>): AttrRow[] {
  return Object.entries(value).map(([key, item]) => ({ key, value: String(item) }));
}

export function Playground({
  envKey,
  envName,
  flag,
  flags,
  draft,
  dirty,
  segments,
}: {
  envKey: string;
  envName: string;
  flag?: Flag;
  flags?: Flag[];
  draft?: Flag;
  dirty?: boolean;
  segments?: Segment[];
}) {
  const [open, setOpen] = useState(Boolean(flag));
  const [targetingKey, setTargetingKey] = useState("beta-user-1");
  const [rows, setRows] = useState<AttrRow[]>([
    { key: "plan", value: "beta" },
    { key: "country", value: "US" },
  ]);
  const [jsonMode, setJsonMode] = useState(false);
  const [json, setJson] = useState('{\n  "plan": "beta",\n  "country": "US"\n}');
  const [result, setResult] = useState<EvaluationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [flagKey, setFlagKey] = useState(flag?.key ?? flags?.[0]?.key ?? "");
  const [localSegments, setLocalSegments] = useState<Segment[]>(segments ?? []);

  useEffect(() => {
    if (flag?.key) setFlagKey(flag.key);
  }, [flag?.key]);

  useEffect(() => {
    if (!flagKey && flags?.[0]?.key) setFlagKey(flags[0].key);
  }, [flags, flagKey]);

  useEffect(() => {
    if (segments) setLocalSegments(segments);
    else void api.segments(envKey).then(setLocalSegments).catch(() => setLocalSegments([]));
  }, [envKey, segments]);

  const parsed = useMemo(() => {
    if (jsonMode) {
      try {
        return JSON.parse(json) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return Object.fromEntries(rows.filter((row) => row.key.trim()).map((row) => [row.key.trim(), row.value]));
  }, [jsonMode, json, rows]);

  const evaluate = async () => {
    setError(null);
    setResult(null);
    if (!parsed) {
      setError('Attributes must be a JSON object, for example { "plan": "beta" }.');
      return;
    }
    const key = flag?.key ?? flagKey;
    if (!key) {
      setError("Choose a flag to evaluate.");
      return;
    }
    setBusy(true);
    try {
      const context = { targetingKey, ...parsed };
      if (dirty && draft) {
        const details = evaluateFlag({
          flag: draft,
          flagKey: draft.key,
          context,
          segments: localSegments,
        });
        setResult(details as EvaluationResult);
      } else {
        setResult(await api.evaluate(envKey, key, context));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="h-fit self-start rounded-2xl border border-line bg-surface p-4 shadow-panel" data-testid="playground">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Evaluation playground</h2>
          <p className="text-sm text-muted">
            {flag ? `Evaluating ${flag.key} in ${envName}` : `Choose a flag in ${envName}`}
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={() => setOpen((value) => !value)}>
          {open ? "Hide" : "Evaluate"}
        </Button>
      </div>
      {open ? (
        <div className="mt-4 space-y-3">
          <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-ink" data-testid="playground-mode">
            {dirty
              ? "Evaluating the unsaved draft on this page."
              : "Evaluating the last saved configuration."}
          </p>
          {!flag && (
            <Field label="Flag" htmlFor="playground-flag">
              <Select
                id="playground-flag"
                data-testid="playground-flag"
                value={flagKey}
                onChange={(e) => setFlagKey(e.target.value)}
              >
                <option value="">Choose a flag</option>
                {(flags ?? []).map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.name ?? item.key}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`preset-${preset.id}`}
                title={preset.hint}
                className="min-h-11 rounded-full border border-line px-3 text-sm text-ink hover:border-accent"
                onClick={() => {
                  setTargetingKey(preset.targetingKey);
                  setRows(rowsFromObject(preset.attributes));
                  setJson(JSON.stringify(preset.attributes, null, 2));
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <Field label="User or targeting key" htmlFor="playground-targeting-key">
            <Input
              id="playground-targeting-key"
              data-testid="playground-targeting-key"
              className="font-mono"
              value={targetingKey}
              onChange={(e) => setTargetingKey(e.target.value)}
            />
          </Field>
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Attributes</p>
            <button
              type="button"
              className="text-sm font-medium text-accent"
              onClick={() => {
                if (!jsonMode && parsed) setJson(JSON.stringify(parsed, null, 2));
                if (jsonMode && parsed) setRows(rowsFromObject(parsed));
                setJsonMode((value) => !value);
              }}
            >
              {jsonMode ? "Use attribute rows" : "Edit as JSON"}
            </button>
          </div>
          {jsonMode ? (
            <Field label="Attributes JSON" htmlFor="playground-attributes">
              <Textarea
                id="playground-attributes"
                data-testid="playground-attributes"
                className="font-mono"
                value={json}
                onChange={(e) => setJson(e.target.value)}
              />
            </Field>
          ) : (
            <div className="space-y-2">
              {rows.map((row, index) => (
                <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                  <Input
                    aria-label={`Attribute name ${index + 1}`}
                    placeholder="plan"
                    value={row.key}
                    onChange={(e) =>
                      setRows(rows.map((item, i) => (i === index ? { ...item, key: e.target.value } : item)))
                    }
                  />
                  <Input
                    aria-label={`Attribute value ${index + 1}`}
                    placeholder="beta"
                    value={row.value}
                    onChange={(e) =>
                      setRows(rows.map((item, i) => (i === index ? { ...item, value: e.target.value } : item)))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setRows(rows.filter((_, i) => i !== index))}
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button type="button" variant="secondary" onClick={() => setRows([...rows, { key: "", value: "" }])}>
                Add attribute
              </Button>
              <textarea data-testid="playground-attributes" className="hidden" readOnly value={JSON.stringify(parsed ?? {})} />
            </div>
          )}
          <Button type="button" data-testid="playground-evaluate" disabled={busy} onClick={() => void evaluate()}>
            {busy ? "Evaluating…" : "Evaluate"}
          </Button>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          {result ? (
            <div className="space-y-1 rounded-xl border border-line bg-canvas p-3 text-sm" data-testid="playground-result" role="status">
              {result.reason === "ERROR" || result.errorCode ? (
                <p className="text-danger">{result.errorMessage ?? "Evaluation failed. Check the flag key and try again."}</p>
              ) : (
                <>
                  <div>
                    Value: <span data-testid="playground-value" className="font-mono">{String(result.value)}</span>
                  </div>
                  <div>
                    Variant: <span data-testid="playground-variant" className="font-mono">{result.variant ?? "—"}</span>
                  </div>
                  <div>
                    Reason:{" "}
                    <span data-testid="playground-reason">{reasonLabel(result.reason, result.explanation)}</span>
                    <span className="ml-2 font-mono text-muted" data-testid="playground-reason-code">
                      {result.reason}
                    </span>
                  </div>
                  {result.explanation?.matchedRuleId ? <div>Rule: {result.explanation.matchedRuleId}</div> : null}
                  {result.explanation?.matchedSegments?.length ? (
                    <div>
                      Segments:{" "}
                      <span data-testid="playground-segments">{result.explanation.matchedSegments.join(", ")}</span>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
