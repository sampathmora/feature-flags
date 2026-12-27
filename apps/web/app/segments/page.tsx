"use client";

import { useEffect, useState } from "react";
import { useEnv } from "@/components/EnvProvider";
import { api } from "@/lib/api";
import type { Operator, Segment } from "@/lib/types";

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

function emptySegment(): Segment {
  return {
    key: "",
    name: "",
    description: "",
    includedKeys: [],
    excludedKeys: [],
    rules: [],
  };
}

export default function SegmentsPage() {
  const { envKey } = useEnv();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [draft, setDraft] = useState<Segment>(emptySegment());
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setSegments(await api.segments(envKey));
  };

  useEffect(() => {
    void load();
  }, [envKey]);

  const save = async () => {
    setError(null);
    try {
      if (editingKey) {
        await api.updateSegment(envKey, editingKey, draft);
      } else {
        await api.createSegment(envKey, draft);
      }
      setDraft(emptySegment());
      setEditingKey(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  };

  return (
    <div className="p-6 grid grid-cols-[1fr_420px] gap-6">
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Segments</h1>
        <p className="text-sm text-slate-400">Reusable user groups with includes, excludes, and attribute rules.</p>
        <div className="space-y-3">
          {segments.map((segment) => (
            <div key={segment.key} className="rounded-xl border border-ink-700 bg-ink-900 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">{segment.name ?? segment.key}</div>
                  <div className="font-mono text-xs text-slate-500">{segment.key}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="text-xs text-accent"
                    onClick={() => {
                      setEditingKey(segment.key);
                      setDraft(segment);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-xs text-rose-400"
                    onClick={async () => {
                      await api.deleteSegment(envKey, segment.key);
                      await load();
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-400">
                Included: {segment.includedKeys.join(", ") || "—"} · Excluded:{" "}
                {segment.excludedKeys.join(", ") || "—"} · Rules: {segment.rules.length}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-xl border border-ink-700 bg-ink-900 p-4 space-y-3 h-fit">
        <h2 className="font-medium">{editingKey ? `Edit ${editingKey}` : "New segment"}</h2>
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <input
          data-testid="segment-key"
          disabled={Boolean(editingKey)}
          className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 font-mono text-sm"
          placeholder="segment-key"
          value={draft.key}
          onChange={(e) => setDraft({ ...draft, key: e.target.value })}
        />
        <input
          data-testid="segment-name"
          className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 text-sm"
          placeholder="Name"
          value={draft.name ?? ""}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
        <label className="block text-xs text-slate-500">Included keys</label>
        <input
          data-testid="segment-included"
          className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 font-mono text-sm"
          value={draft.includedKeys.join(", ")}
          onChange={(e) =>
            setDraft({
              ...draft,
              includedKeys: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
            })
          }
        />
        <label className="block text-xs text-slate-500">Excluded keys</label>
        <input
          data-testid="segment-excluded"
          className="w-full rounded-md border border-ink-600 bg-ink-800 px-3 py-2 font-mono text-sm"
          value={draft.excludedKeys.join(", ")}
          onChange={(e) =>
            setDraft({
              ...draft,
              excludedKeys: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
            })
          }
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-500">Attribute rules</span>
          <button
            type="button"
            className="text-xs text-accent"
            onClick={() =>
              setDraft({
                ...draft,
                rules: [
                  ...draft.rules,
                  { clauses: [{ attribute: "plan", operator: "equals", values: ["enterprise"] }] },
                ],
              })
            }
          >
            Add rule
          </button>
        </div>
        {draft.rules.map((rule, ruleIndex) => (
          <div key={ruleIndex} className="space-y-2 rounded-md border border-ink-700 p-2">
            {rule.clauses.map((clause, clauseIndex) => (
              <div key={clauseIndex} className="grid grid-cols-3 gap-1">
                <input
                  className="rounded border border-ink-600 bg-ink-800 px-2 py-1 text-xs"
                  value={clause.attribute}
                  onChange={(e) => {
                    const rules = draft.rules.map((item, i) =>
                      i === ruleIndex
                        ? {
                            ...item,
                            clauses: item.clauses.map((c, j) =>
                              j === clauseIndex ? { ...c, attribute: e.target.value } : c,
                            ),
                          }
                        : item,
                    );
                    setDraft({ ...draft, rules });
                  }}
                />
                <select
                  className="rounded border border-ink-600 bg-ink-800 px-2 py-1 text-xs"
                  value={clause.operator}
                  onChange={(e) => {
                    const rules = draft.rules.map((item, i) =>
                      i === ruleIndex
                        ? {
                            ...item,
                            clauses: item.clauses.map((c, j) =>
                              j === clauseIndex ? { ...c, operator: e.target.value as Operator } : c,
                            ),
                          }
                        : item,
                    );
                    setDraft({ ...draft, rules });
                  }}
                >
                  {OPERATORS.map((op) => (
                    <option key={op}>{op}</option>
                  ))}
                </select>
                <input
                  className="rounded border border-ink-600 bg-ink-800 px-2 py-1 text-xs"
                  value={clause.values.join(",")}
                  onChange={(e) => {
                    const rules = draft.rules.map((item, i) =>
                      i === ruleIndex
                        ? {
                            ...item,
                            clauses: item.clauses.map((c, j) =>
                              j === clauseIndex
                                ? { ...c, values: e.target.value.split(",").map((s) => s.trim()) }
                                : c,
                            ),
                          }
                        : item,
                    );
                    setDraft({ ...draft, rules });
                  }}
                />
              </div>
            ))}
          </div>
        ))}
        <button
          type="button"
          data-testid="save-segment"
          onClick={() => void save()}
          className="rounded-md bg-accent px-3 py-2 text-sm font-medium"
        >
          {editingKey ? "Update segment" : "Create segment"}
        </button>
      </div>
    </div>
  );
}
