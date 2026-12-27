"use client";

import { useEffect, useState } from "react";
import { useEnv } from "@/components/EnvProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, Input } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { api } from "@/lib/api";
import { OPERATOR_LABELS } from "@/lib/copy";
import type { Operator, Segment } from "@/lib/types";

const OPERATORS = Object.keys(OPERATOR_LABELS) as Operator[];

function emptySegment(): Segment {
  return { key: "", name: "", description: "", includedKeys: [], excludedKeys: [], rules: [] };
}

export default function SegmentsPage() {
  const { envKey, envName } = useEnv();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [draft, setDraft] = useState<Segment>(emptySegment());
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Segment | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);

  const load = async () => {
    try {
      setSegments(await api.segments(envKey));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load segments. Retry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    void load();
  }, [envKey]);

  const save = async (confirmed = false) => {
    if (!draft.key.trim()) {
      setError("Segment key is required.");
      return;
    }
    if (envKey === "prod" && !confirmed) {
      setConfirmSave(true);
      return;
    }
    setConfirmSave(false);
    setError(null);
    try {
      if (editingKey) await api.updateSegment(envKey, editingKey, draft);
      else await api.createSegment(envKey, draft);
      setNotice(`${editingKey ? "Updated" : "Created"} segment ${draft.key} in ${envName}.`);
      setDraft(emptySegment());
      setEditingKey(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  };

  return (
    <div className="mx-auto grid max-w-[1400px] gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:p-6">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">Segments</h1>
          <p className="text-sm text-muted">Reusable user groups for {envName}.</p>
        </div>
        {loading ? <p className="text-sm text-muted">Loading segments…</p> : null}
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="text-sm text-accent" role="status">
            {notice}
          </p>
        ) : null}
        {!loading && segments.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
            No segments yet. Create one to reuse the same audience across flags.
          </p>
        ) : null}
        <div className="space-y-3">
          {segments.map((segment) => (
            <article key={segment.key} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{segment.name ?? segment.key}</h2>
                  <p className="font-mono text-sm text-muted">{segment.key}</p>
                  {segment.description ? <p className="mt-1 text-sm text-muted">{segment.description}</p> : null}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setEditingKey(segment.key);
                      setDraft(segment);
                    }}
                  >
                    Edit
                  </Button>
                  <Button type="button" variant="danger" onClick={() => setPendingDelete(segment)}>
                    Delete
                  </Button>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted">
                Included: {segment.includedKeys.join(", ") || "none"} · Excluded: {segment.excludedKeys.join(", ") || "none"}
              </p>
              <p className="text-sm text-muted">
                {segment.rules.length
                  ? segment.rules
                      .map((rule) =>
                        rule.clauses
                          .map((clause) => `${clause.attribute} ${OPERATOR_LABELS[clause.operator]} ${clause.values.join(", ")}`)
                          .join(" and "),
                      )
                      .join(" or ")
                  : "No attribute rules"}
              </p>
            </article>
          ))}
        </div>
      </div>
      <div className="h-fit space-y-3 rounded-2xl border border-line bg-surface p-4">
        <h2 className="font-semibold">{editingKey ? `Edit ${editingKey}` : "New segment"}</h2>
        <Field label="Segment key" htmlFor="segment-key">
          <Input
            id="segment-key"
            data-testid="segment-key"
            disabled={Boolean(editingKey)}
            className="font-mono"
            value={draft.key}
            onChange={(e) => setDraft({ ...draft, key: e.target.value })}
          />
        </Field>
        <Field label="Name" htmlFor="segment-name">
          <Input
            id="segment-name"
            data-testid="segment-name"
            value={draft.name ?? ""}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </Field>
        <Field label="Included keys" htmlFor="segment-included" hint="Comma-separated targeting keys.">
          <Input
            id="segment-included"
            data-testid="segment-included"
            className="font-mono"
            value={draft.includedKeys.join(", ")}
            onChange={(e) =>
              setDraft({
                ...draft,
                includedKeys: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
          />
        </Field>
        <Field label="Excluded keys" htmlFor="segment-excluded" hint="Excludes win over includes and rules.">
          <Input
            id="segment-excluded"
            data-testid="segment-excluded"
            className="font-mono"
            value={draft.excludedKeys.join(", ")}
            onChange={(e) =>
              setDraft({
                ...draft,
                excludedKeys: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
          />
        </Field>
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Attribute rules</p>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              setDraft({
                ...draft,
                rules: [...draft.rules, { clauses: [{ attribute: "plan", operator: "equals", values: ["enterprise"] }] }],
              })
            }
          >
            Add rule
          </Button>
        </div>
        {draft.rules.map((rule, ruleIndex) => (
          <div key={ruleIndex} className="space-y-2">
            {rule.clauses.map((clause, clauseIndex) => (
              <div key={clauseIndex} className="grid gap-2">
                <Input
                  aria-label="Rule attribute"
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
                <Select
                  aria-label="Rule operator"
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
                    <option key={op} value={op}>
                      {OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </Select>
                <Input
                  aria-label="Rule values"
                  value={clause.values.join(", ")}
                  onChange={(e) => {
                    const rules = draft.rules.map((item, i) =>
                      i === ruleIndex
                        ? {
                            ...item,
                            clauses: item.clauses.map((c, j) =>
                              j === clauseIndex
                                ? { ...c, values: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }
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
        <div className="flex gap-2">
          {editingKey ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditingKey(null);
                setDraft(emptySegment());
              }}
            >
              Cancel
            </Button>
          ) : null}
          <Button type="button" data-testid="save-segment" onClick={() => void save()}>
            {editingKey ? `Update in ${envName}` : `Create in ${envName}`}
          </Button>
        </div>
      </div>
      <Dialog
        open={confirmSave}
        title={`${editingKey ? "Update" : "Create"} segment in ${envName}?`}
        confirmLabel={`${editingKey ? "Update" : "Create"} in ${envName}`}
        danger
        confirmTestId="confirm-save-segment"
        onClose={() => setConfirmSave(false)}
        onConfirm={() => void save(true)}
      >
        This writes segment {draft.key || "changes"} to {envName}. Flags that use this segment will evaluate against the saved membership.
      </Dialog>
      <Dialog
        open={Boolean(pendingDelete)}
        title={`Delete ${pendingDelete?.key} in ${envName}?`}
        confirmLabel={`Delete in ${envName}`}
        danger
        confirmTestId="confirm-delete-segment"
        onClose={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          await api.deleteSegment(envKey, pendingDelete.key);
          setPendingDelete(null);
          await load();
        }}
      >
        Flags that target this segment will stop matching it.
      </Dialog>
    </div>
  );
}
