"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Playground } from "./Playground";
import { api } from "@/lib/api";
import type {
  Flag,
  FlagType,
  Operator,
  Segment,
  ServeConfig,
  TargetingClause,
  TargetingRule,
} from "@/lib/types";

const OPERATORS: Operator[] = [
  "equals",
  "not_equals",
  "in",
  "not_in",
  "contains",
  "starts_with",
  "ends_with",
  "regex",
  "gt",
  "gte",
  "lt",
  "lte",
];

function emptyFlag(type: FlagType = "boolean"): Flag {
  if (type === "boolean") {
    return {
      key: "",
      name: "",
      description: "",
      type,
      enabled: true,
      variations: [
        { key: "on", value: true, name: "On" },
        { key: "off", value: false, name: "Off" },
      ],
      offVariation: "off",
      fallthrough: { type: "variation", variationKey: "off" },
      targets: { on: [], off: [] },
      rules: [],
    };
  }
  return {
    key: "",
    name: "",
    description: "",
    type,
    enabled: true,
    variations: [
      { key: "control", value: "control", name: "Control" },
      { key: "variant-a", value: "variant-a", name: "Variant A" },
    ],
    offVariation: "control",
    fallthrough: { type: "variation", variationKey: "control" },
    targets: { control: [], "variant-a": [] },
    rules: [],
  };
}

function ServeEditor({
  flag,
  serve,
  onChange,
}: {
  flag: Flag;
  serve: ServeConfig;
  onChange: (serve: ServeConfig) => void;
}) {
  const rollout =
    serve.type === "rollout"
      ? serve.rollout.variations
      : flag.variations.map((v, i) => ({
          variationKey: v.key,
          weight: i === 0 ? 100 : 0,
        }));

  return (
    <div className="space-y-2">
      <select
        className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
        value={serve.type}
        onChange={(e) => {
          if (e.target.value === "variation") {
            onChange({ type: "variation", variationKey: flag.variations[0]?.key ?? flag.offVariation });
          } else {
            onChange({ type: "rollout", rollout: { variations: rollout } });
          }
        }}
      >
        <option value="variation">Fixed variation</option>
        <option value="rollout">Percentage rollout</option>
      </select>
      {serve.type === "variation" ? (
        <select
          className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
          value={serve.variationKey}
          onChange={(e) => onChange({ type: "variation", variationKey: e.target.value })}
        >
          {flag.variations.map((v) => (
            <option key={v.key} value={v.key}>
              {v.key}
            </option>
          ))}
        </select>
      ) : (
        <div className="space-y-2">
          {serve.rollout.variations.map((entry, index) => (
            <label key={entry.variationKey} className="flex items-center gap-3 text-sm">
              <span className="w-24 font-mono text-xs">{entry.variationKey}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={entry.weight}
                onChange={(e) => {
                  const next = serve.rollout.variations.map((item, i) =>
                    i === index ? { ...item, weight: Number(e.target.value) } : item,
                  );
                  onChange({ type: "rollout", rollout: { variations: next } });
                }}
              />
              <span className="w-10 text-xs">{entry.weight}%</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function FlagEditor({
  envKey,
  initial,
  isNew,
}: {
  envKey: string;
  initial?: Flag;
  isNew?: boolean;
}) {
  const router = useRouter();
  const [flag, setFlag] = useState<Flag>(initial ?? emptyFlag());
  const [segments, setSegments] = useState<Segment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initial) setFlag(initial);
  }, [initial]);

  useEffect(() => {
    void api.segments(envKey).then(setSegments);
  }, [envKey]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (isNew) {
        await api.createFlag(envKey, flag);
        router.push(`/flags/${flag.key}`);
      } else {
        await api.updateFlag(envKey, flag.key, flag);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const updateRule = (index: number, rule: TargetingRule) => {
    setFlag({ ...flag, rules: flag.rules.map((item, i) => (i === index ? rule : item)) });
  };

  return (
    <div className="grid grid-cols-[1fr_360px] min-h-screen">
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold">{isNew ? "Create flag" : flag.name || flag.key}</h1>
            <p className="text-sm text-slate-400">Variations, targeting rules, and default fallthrough.</p>
          </div>
          <div className="flex gap-2">
            {!isNew && (
              <button
                type="button"
                data-testid="editor-toggle"
                className="rounded-md border border-ink-600 px-3 py-2 text-sm"
                onClick={async () => {
                  try {
                    const updated = await api.toggleFlag(envKey, flag.key);
                    setFlag(updated);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Toggle failed");
                  }
                }}
              >
                {flag.enabled ? "Turn off" : "Turn on"}
              </button>
            )}
            <button
              type="button"
              data-testid="save-flag"
              disabled={saving}
              onClick={() => void save()}
              className="rounded-md bg-accent px-3 py-2 text-sm font-medium"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
        {error && <p className="text-sm text-rose-400">{error}</p>}

        <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 grid grid-cols-2 gap-4">
          <label className="text-sm space-y-1">
            <span className="text-slate-400">Key</span>
            <input
              data-testid="flag-key"
              disabled={!isNew}
              className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 font-mono"
              value={flag.key}
              onChange={(e) => setFlag({ ...flag, key: e.target.value })}
            />
          </label>
          <label className="text-sm space-y-1">
            <span className="text-slate-400">Name</span>
            <input
              data-testid="flag-name"
              className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2"
              value={flag.name ?? ""}
              onChange={(e) => setFlag({ ...flag, name: e.target.value })}
            />
          </label>
          <label className="text-sm space-y-1">
            <span className="text-slate-400">Type</span>
            <select
              data-testid="flag-type"
              disabled={!isNew}
              className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2"
              value={flag.type}
              onChange={(e) => {
                const next = emptyFlag(e.target.value as FlagType);
                setFlag({
                  ...next,
                  key: flag.key,
                  name: flag.name,
                  description: flag.description,
                });
              }}
            >
              <option value="boolean">boolean</option>
              <option value="string">string</option>
            </select>
          </label>
          <label className="text-sm space-y-1 col-span-2">
            <span className="text-slate-400">Description</span>
            <input
              className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2"
              value={flag.description ?? ""}
              onChange={(e) => setFlag({ ...flag, description: e.target.value })}
            />
          </label>
        </section>

        <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Variations</h2>
            <button
              type="button"
              className="text-xs text-accent"
              onClick={() =>
                setFlag({
                  ...flag,
                  variations: [
                    ...flag.variations,
                    {
                      key: `variant-${flag.variations.length}`,
                      value: flag.type === "boolean" ? false : `variant-${flag.variations.length}`,
                    },
                  ],
                })
              }
            >
              Add variation
            </button>
          </div>
          {flag.variations.map((variation, index) => (
            <div key={index} className="grid grid-cols-3 gap-2">
              <input
                className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 font-mono text-sm"
                value={variation.key}
                onChange={(e) => {
                  const variations = flag.variations.map((item, i) =>
                    i === index ? { ...item, key: e.target.value } : item,
                  );
                  setFlag({ ...flag, variations });
                }}
              />
              <input
                className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 font-mono text-sm"
                value={String(variation.value)}
                onChange={(e) => {
                  const raw = e.target.value;
                  const value = flag.type === "boolean" ? raw === "true" : raw;
                  const variations = flag.variations.map((item, i) =>
                    i === index ? { ...item, value } : item,
                  );
                  setFlag({ ...flag, variations });
                }}
              />
              <input
                className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
                value={variation.name ?? ""}
                placeholder="Display name"
                onChange={(e) => {
                  const variations = flag.variations.map((item, i) =>
                    i === index ? { ...item, name: e.target.value } : item,
                  );
                  setFlag({ ...flag, variations });
                }}
              />
            </div>
          ))}
          <label className="text-sm space-y-1 block">
            <span className="text-slate-400">Off variation</span>
            <select
              className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1"
              value={flag.offVariation}
              onChange={(e) => setFlag({ ...flag, offVariation: e.target.value })}
            >
              {flag.variations.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.key}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-3">
          <h2 className="font-medium">Individual user overrides</h2>
          {flag.variations.map((variation) => (
            <label key={variation.key} className="block text-sm space-y-1">
              <span className="text-slate-400 font-mono">{variation.key}</span>
              <input
                className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 font-mono text-sm"
                placeholder="user-1, user-2"
                value={(flag.targets[variation.key] ?? []).join(", ")}
                onChange={(e) =>
                  setFlag({
                    ...flag,
                    targets: {
                      ...flag.targets,
                      [variation.key]: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  })
                }
              />
            </label>
          ))}
        </section>

        <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Targeting rules</h2>
            <button
              type="button"
              data-testid="add-rule"
              className="text-xs text-accent"
              onClick={() =>
                setFlag({
                  ...flag,
                  rules: [
                    ...flag.rules,
                    {
                      id: `rule-${flag.rules.length + 1}`,
                      clauses: [{ type: "in_segment", segmentKey: segments[0]?.key ?? "" }],
                      serve: { type: "variation", variationKey: flag.variations[0]?.key ?? "on" },
                    },
                  ],
                })
              }
            >
              Add rule
            </button>
          </div>
          {flag.rules.map((rule, ruleIndex) => (
            <div key={rule.id} className="rounded-lg border border-ink-700 p-3 space-y-3">
              <div className="flex gap-2">
                <input
                  className="flex-1 rounded-md border border-ink-600 bg-ink-800 px-2 py-1 font-mono text-sm"
                  value={rule.id}
                  onChange={(e) => updateRule(ruleIndex, { ...rule, id: e.target.value })}
                />
                <button
                  type="button"
                  className="text-xs text-rose-400"
                  onClick={() =>
                    setFlag({ ...flag, rules: flag.rules.filter((_, i) => i !== ruleIndex) })
                  }
                >
                  Remove
                </button>
              </div>
              {rule.clauses.map((clause, clauseIndex) => (
                <ClauseEditor
                  key={clauseIndex}
                  clause={clause}
                  segments={segments}
                  onChange={(next) =>
                    updateRule(ruleIndex, {
                      ...rule,
                      clauses: rule.clauses.map((item, i) => (i === clauseIndex ? next : item)),
                    })
                  }
                />
              ))}
              <button
                type="button"
                className="text-xs text-slate-400"
                onClick={() =>
                  updateRule(ruleIndex, {
                    ...rule,
                    clauses: [
                      ...rule.clauses,
                      { type: "attribute", attribute: "plan", operator: "equals", values: ["enterprise"] },
                    ],
                  })
                }
              >
                Add clause
              </button>
              <ServeEditor
                flag={flag}
                serve={rule.serve}
                onChange={(serve) => updateRule(ruleIndex, { ...rule, serve })}
              />
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-3">
          <h2 className="font-medium">Default fallthrough</h2>
          <ServeEditor
            flag={flag}
            serve={flag.fallthrough}
            onChange={(fallthrough) => setFlag({ ...flag, fallthrough })}
          />
        </section>
      </div>
      <div className="border-l border-ink-800 p-4">
        {!isNew && <Playground envKey={envKey} flag={flag} />}
      </div>
    </div>
  );
}

function ClauseEditor({
  clause,
  segments,
  onChange,
}: {
  clause: TargetingClause;
  segments: Segment[];
  onChange: (clause: TargetingClause) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-2">
      <select
        data-testid="clause-type"
        className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
        value={clause.type}
        onChange={(e) => {
          const type = e.target.value;
          if (type === "attribute") {
            onChange({ type: "attribute", attribute: "plan", operator: "equals", values: ["enterprise"] });
          } else if (type === "not_in_segment") {
            onChange({ type: "not_in_segment", segmentKey: segments[0]?.key ?? "" });
          } else {
            onChange({ type: "in_segment", segmentKey: segments[0]?.key ?? "" });
          }
        }}
      >
        <option value="in_segment">in segment</option>
        <option value="not_in_segment">not in segment</option>
        <option value="attribute">attribute</option>
      </select>
      {clause.type === "attribute" ? (
        <>
          <input
            className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
            value={clause.attribute}
            onChange={(e) => onChange({ ...clause, attribute: e.target.value })}
          />
          <select
            className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
            value={clause.operator}
            onChange={(e) => onChange({ ...clause, operator: e.target.value as Operator })}
          >
            {OPERATORS.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
          <input
            className="rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
            value={clause.values.join(",")}
            onChange={(e) =>
              onChange({
                ...clause,
                values: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
          />
        </>
      ) : (
        <select
          data-testid="clause-segment"
          className="col-span-3 rounded-md border border-ink-600 bg-ink-800 px-2 py-1 text-sm"
          value={clause.segmentKey}
          onChange={(e) => onChange({ ...clause, segmentKey: e.target.value })}
        >
          {segments.map((segment) => (
            <option key={segment.key} value={segment.key}>
              {segment.key}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
