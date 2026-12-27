"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Playground } from "./Playground";
import { useEnv } from "./EnvProvider";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Field, Input } from "./ui/Field";
import { Select } from "./ui/Select";
import { Switch } from "./ui/Switch";
import { api } from "@/lib/api";
import { OPERATOR_LABELS } from "@/lib/copy";
import type {
  Flag,
  FlagType,
  Operator,
  Segment,
  ServeConfig,
  TargetingClause,
  TargetingRule,
} from "@/lib/types";

const OPERATORS = Object.keys(OPERATOR_LABELS) as Operator[];

function emptyFlag(type: FlagType = "boolean"): Flag {
  if (type === "boolean") {
    return {
      key: "",
      name: "",
      description: "",
      type,
      enabled: false,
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
    enabled: false,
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

function renameVariation(flag: Flag, index: number, nextKey: string): Flag {
  const prev = flag.variations[index]?.key;
  const variations = flag.variations.map((item, i) => (i === index ? { ...item, key: nextKey } : item));
  const remap = (key: string) => (key === prev ? nextKey : key);
  const targets: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(flag.targets)) {
    targets[remap(key)] = values;
  }
  const remapServe = (serve: ServeConfig): ServeConfig =>
    serve.type === "variation"
      ? { type: "variation", variationKey: remap(serve.variationKey) }
      : {
          type: "rollout",
          rollout: {
            variations: serve.rollout.variations.map((item) => ({
              ...item,
              variationKey: remap(item.variationKey),
            })),
          },
        };
  return {
    ...flag,
    variations,
    offVariation: remap(flag.offVariation),
    fallthrough: remapServe(flag.fallthrough),
    targets,
    rules: flag.rules.map((rule) => ({ ...rule, serve: remapServe(rule.serve) })),
  };
}

function ServeEditor({
  flag,
  serve,
  onChange,
  idPrefix,
}: {
  flag: Flag;
  serve: ServeConfig;
  onChange: (serve: ServeConfig) => void;
  idPrefix: string;
}) {
  const rollout =
    serve.type === "rollout"
      ? serve.rollout.variations
      : flag.variations.map((v, i) => ({ variationKey: v.key, weight: i === 0 ? 100 : 0 }));
  const total = serve.type === "rollout" ? serve.rollout.variations.reduce((sum, item) => sum + item.weight, 0) : 100;

  return (
    <div className="space-y-3">
      <Field label="Serve" htmlFor={`${idPrefix}-serve`}>
        <Select
          id={`${idPrefix}-serve`}
          value={serve.type}
          onChange={(e) => {
            if (e.target.value === "variation") {
              onChange({ type: "variation", variationKey: flag.variations[0]?.key ?? flag.offVariation });
            } else {
              onChange({ type: "rollout", rollout: { variations: rollout } });
            }
          }}
        >
          <option value="variation">One variation</option>
          <option value="rollout">Percentage rollout</option>
        </Select>
      </Field>
      {serve.type === "variation" ? (
        <Field label="Variation" htmlFor={`${idPrefix}-variation`}>
          <Select
            id={`${idPrefix}-variation`}
            value={serve.variationKey}
            onChange={(e) => onChange({ type: "variation", variationKey: e.target.value })}
          >
            {flag.variations.map((v) => (
              <option key={v.key} value={v.key}>
                {v.name ?? v.key}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <div className="space-y-3">
          <div className="flex h-3 overflow-hidden rounded-full bg-canvas">
            {serve.rollout.variations.map((entry, index) => (
              <div
                key={entry.variationKey}
                className={index % 2 === 0 ? "bg-accent" : "bg-[#7aa892]"}
                style={{ width: `${Math.max(entry.weight, 0)}%` }}
              />
            ))}
          </div>
          {serve.rollout.variations.map((entry, index) => (
            <div key={entry.variationKey} className="grid grid-cols-[1fr_1fr_72px] items-center gap-3">
              <span className="text-sm">{entry.variationKey}</span>
              <input
                type="range"
                min={0}
                max={100}
                aria-label={`${entry.variationKey} percentage`}
                value={entry.weight}
                onChange={(e) => {
                  const next = serve.rollout.variations.map((item, i) =>
                    i === index ? { ...item, weight: Number(e.target.value) } : item,
                  );
                  onChange({ type: "rollout", rollout: { variations: next } });
                }}
              />
              <Input
                aria-label={`${entry.variationKey} percent`}
                type="number"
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
            </div>
          ))}
          <p className={`text-sm ${total === 100 ? "text-muted" : "text-danger"}`}>Total: {total}%</p>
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
  const { envName, setEditorDirty } = useEnv();
  const [flag, setFlag] = useState<Flag>(initial ?? emptyFlag());
  const [baseline, setBaseline] = useState<Flag>(initial ?? emptyFlag());
  const [segments, setSegments] = useState<Segment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirmToggle, setConfirmToggle] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmType, setConfirmType] = useState<FlagType | null>(null);
  const [confirmLeave, setConfirmLeave] = useState<string | null>(null);
  const dirty = useMemo(() => JSON.stringify(flag) !== JSON.stringify(baseline), [flag, baseline]);

  useEffect(() => {
    setEditorDirty(dirty);
    return () => setEditorDirty(false);
  }, [dirty, setEditorDirty]);

  useEffect(() => {
    if (initial) {
      setFlag(initial);
      setBaseline(initial);
    }
  }, [initial]);

  useEffect(() => {
    void api.segments(envKey).then(setSegments).catch(() => setSegments([]));
  }, [envKey]);

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const rolloutInvalid =
    (flag.fallthrough.type === "rollout" &&
      flag.fallthrough.rollout.variations.reduce((sum, item) => sum + item.weight, 0) !== 100) ||
    flag.rules.some(
      (rule) =>
        rule.serve.type === "rollout" &&
        rule.serve.rollout.variations.reduce((sum, item) => sum + item.weight, 0) !== 100,
    );

  const save = async (confirmed = false) => {
    if (!flag.key.trim()) {
      setError("Key is required. Use a stable id such as new-checkout.");
      return;
    }
    if (rolloutInvalid) {
      setError("Each percentage rollout must total 100% before you save.");
      return;
    }
    if (envKey === "prod" && !confirmed) {
      setConfirmSave(true);
      return;
    }
    setConfirmSave(false);
    setSaving(true);
    setError(null);
    try {
      if (isNew) {
        await api.createFlag(envKey, { ...flag, enabled: false });
        router.push(`/flags/${flag.key}?env=${envKey}`);
      } else {
        const updated = await api.updateFlag(envKey, flag.key, flag);
        setFlag(updated);
        setBaseline(updated);
        setSavedAt(new Date().toLocaleTimeString());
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
    <div className={`mx-auto grid max-w-[1400px] gap-6 p-4 lg:p-6 ${isNew ? "" : "lg:grid-cols-[minmax(0,1fr)_360px]"}`}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">
              <Link href={`/?env=${envKey}`} className="hover:text-accent">
                Flags
              </Link>{" "}
              / {isNew ? "New flag" : flag.name || flag.key}
            </p>
            <h1 className="text-2xl font-semibold">{isNew ? "Create flag" : flag.name || flag.key}</h1>
            <div className="mt-2 flex items-center gap-2">
              {!isNew ? <Badge tone={flag.enabled ? "on" : "off"}>{flag.enabled ? "Enabled" : "Disabled"}</Badge> : null}
              {dirty ? <Badge>Unsaved changes</Badge> : null}
              {savedAt ? <span className="text-sm text-muted">Saved at {savedAt}</span> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                if (dirty) setConfirmLeave(`/?env=${envKey}`);
                else router.push(`/?env=${envKey}`);
              }}
            >
              Cancel
            </Button>
            {!isNew && (
              <Switch
                checked={flag.enabled}
                testId="editor-toggle"
                label={`${flag.enabled ? "Disable" : "Enable"} ${flag.name ?? flag.key} in ${envName}`}
                onCheckedChange={() => setConfirmToggle(true)}
              />
            )}
            <Button type="button" data-testid="save-flag" disabled={saving} onClick={() => void save()}>
              {saving ? "Saving…" : `Save to ${envName}`}
            </Button>
          </div>
        </div>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <section className="grid gap-4 rounded-2xl border border-line bg-surface p-4 md:grid-cols-2">
          <Field label="Key" htmlFor="flag-key" hint={isNew ? "Stable id used by SDKs, for example new-checkout." : "Key cannot be changed."}>
            <Input
              id="flag-key"
              data-testid="flag-key"
              disabled={!isNew}
              className="font-mono"
              value={flag.key}
              onChange={(e) => setFlag({ ...flag, key: e.target.value })}
            />
          </Field>
          <Field label="Name" htmlFor="flag-name">
            <Input
              id="flag-name"
              data-testid="flag-name"
              value={flag.name ?? ""}
              onChange={(e) => setFlag({ ...flag, name: e.target.value })}
            />
          </Field>
          <Field label="Type" htmlFor="flag-type">
            <Select
              id="flag-type"
              data-testid="flag-type"
              disabled={!isNew}
              value={flag.type}
              onChange={(e) => {
                if (!isNew) return;
                const nextType = e.target.value as FlagType;
                if (nextType === flag.type) return;
                setConfirmType(nextType);
              }}
            >
              <option value="boolean">Boolean</option>
              <option value="string">String</option>
            </Select>
          </Field>
          <Field label="Description" htmlFor="flag-description">
            <Input
              id="flag-description"
              value={flag.description ?? ""}
              onChange={(e) => setFlag({ ...flag, description: e.target.value })}
            />
          </Field>
        </section>

        <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Variations</h2>
            {flag.type === "string" ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setFlag({
                    ...flag,
                    variations: [
                      ...flag.variations,
                      {
                        key: `variant-${flag.variations.length}`,
                        value: `variant-${flag.variations.length}`,
                      },
                    ],
                  })
                }
              >
                Add variation
              </Button>
            ) : null}
          </div>
          <div className="hidden grid-cols-[1fr_1fr_1fr_auto] gap-2 text-sm font-medium text-muted md:grid">
            <span>Key</span>
            <span>Value</span>
            <span>Display name</span>
            <span />
          </div>
          {flag.variations.map((variation, index) => (
            <div key={index} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
              <Input
                aria-label={`Variation ${index + 1} key`}
                className="font-mono"
                value={variation.key}
                onChange={(e) => setFlag(renameVariation(flag, index, e.target.value))}
              />
              {flag.type === "boolean" ? (
                <div
                  className="flex min-h-11 overflow-hidden rounded-lg border border-line"
                  role="group"
                  aria-label={`Variation ${index + 1} value`}
                >
                  {[true, false].map((value) => (
                    <button
                      key={String(value)}
                      type="button"
                      aria-pressed={variation.value === value}
                      className={`flex-1 text-sm font-medium ${
                        variation.value === value ? "bg-accent text-white" : "bg-surface text-ink"
                      }`}
                      onClick={() => {
                        const variations = flag.variations.map((item, i) =>
                          i === index ? { ...item, value } : item,
                        );
                        setFlag({ ...flag, variations });
                      }}
                    >
                      {value ? "True" : "False"}
                    </button>
                  ))}
                </div>
              ) : (
                <Input
                  aria-label={`Variation ${index + 1} value`}
                  value={String(variation.value)}
                  onChange={(e) => {
                    const variations = flag.variations.map((item, i) =>
                      i === index ? { ...item, value: e.target.value } : item,
                    );
                    setFlag({ ...flag, variations });
                  }}
                />
              )}
              <Input
                aria-label={`Variation ${index + 1} display name`}
                value={variation.name ?? ""}
                onChange={(e) => {
                  const variations = flag.variations.map((item, i) =>
                    i === index ? { ...item, name: e.target.value } : item,
                  );
                  setFlag({ ...flag, variations });
                }}
              />
              {flag.type === "string" && flag.variations.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setFlag({ ...flag, variations: flag.variations.filter((_, i) => i !== index) })
                  }
                >
                  Remove
                </Button>
              ) : (
                <span />
              )}
            </div>
          ))}
          <Field
            label="Off variation"
            htmlFor="off-variation"
            hint="When the flag is off, everyone gets this variation."
          >
            <Select
              id="off-variation"
              value={flag.offVariation}
              onChange={(e) => setFlag({ ...flag, offVariation: e.target.value })}
            >
              {flag.variations.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.name ?? v.key}
                </option>
              ))}
            </Select>
          </Field>
        </section>

        <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-semibold">Individual user overrides</h2>
          <p className="text-sm text-muted">Targeting keys that always get this variation, even if a rule would say otherwise.</p>
          {flag.variations.map((variation) => (
            <ChipList
              key={variation.key}
              label={variation.name ?? variation.key}
              values={flag.targets[variation.key] ?? []}
              onChange={(values) =>
                setFlag({ ...flag, targets: { ...flag.targets, [variation.key]: values } })
              }
            />
          ))}
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Targeting rules</h2>
            <Button
              type="button"
              variant="secondary"
              data-testid="add-rule"
              onClick={() =>
                setFlag({
                  ...flag,
                  rules: [
                    ...flag.rules,
                    {
                      id: `rule-${flag.rules.length + 1}`,
                      clauses: [{ type: "in_segment", segmentKey: "" }],
                      serve: { type: "variation", variationKey: flag.variations[0]?.key ?? "on" },
                    },
                  ],
                })
              }
            >
              Add rule
            </Button>
          </div>
          {flag.rules.map((rule, ruleIndex) => (
            <div key={`${rule.id}-${ruleIndex}`} className="space-y-3 border-t border-line pt-4">
              <div className="flex gap-2">
                <Field label="Rule name" htmlFor={`rule-${ruleIndex}`}>
                  <Input
                    id={`rule-${ruleIndex}`}
                    className="font-mono"
                    value={rule.id}
                    onChange={(e) => updateRule(ruleIndex, { ...rule, id: e.target.value })}
                  />
                </Field>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setFlag({ ...flag, rules: flag.rules.filter((_, i) => i !== ruleIndex) })}
                  >
                    Remove rule
                  </Button>
                </div>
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
              <Button
                type="button"
                variant="secondary"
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
                Add condition
              </Button>
              <ServeEditor
                flag={flag}
                serve={rule.serve}
                idPrefix={`rule-${ruleIndex}`}
                onChange={(serve) => updateRule(ruleIndex, { ...rule, serve })}
              />
            </div>
          ))}
        </section>

        <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-semibold">Default fallthrough</h2>
          <p className="text-sm text-muted">Used when no override or rule matches.</p>
          <ServeEditor
            flag={flag}
            serve={flag.fallthrough}
            idPrefix="fallthrough"
            onChange={(fallthrough) => setFlag({ ...flag, fallthrough })}
          />
        </section>

        {!isNew ? (
          <Button type="button" variant="danger" onClick={() => setConfirmDelete(true)}>
            Delete flag in {envName}
          </Button>
        ) : null}
      </div>
      {!isNew ? (
        <div className="lg:sticky lg:top-6">
          <Playground
            envKey={envKey}
            envName={envName}
            flag={flag}
            draft={flag}
            dirty={dirty}
            segments={segments}
          />
        </div>
      ) : null}

      <Dialog
        open={confirmToggle}
        title={flag.enabled ? `Disable in ${envName}?` : `Enable in ${envName}?`}
        confirmLabel={flag.enabled ? `Disable in ${envName}` : `Enable in ${envName}`}
        danger={flag.enabled}
        confirmTestId="confirm-toggle"
        onClose={() => setConfirmToggle(false)}
        onConfirm={async () => {
          try {
            const updated = await api.toggleFlag(envKey, flag.key);
            setFlag({ ...flag, enabled: updated.enabled });
            setBaseline({ ...baseline, enabled: updated.enabled });
            setConfirmToggle(false);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Toggle failed");
            setConfirmToggle(false);
          }
        }}
      >
        {flag.enabled
          ? `Everyone in ${envName} will receive the off variation until you enable this flag again.`
          : `Targeting rules in ${envName} will start serving again.`}
      </Dialog>
      <Dialog
        open={confirmSave}
        title={`Save to ${envName}?`}
        confirmLabel={`Save to ${envName}`}
        danger
        confirmTestId="confirm-save"
        onClose={() => setConfirmSave(false)}
        onConfirm={() => void save(true)}
      >
        This writes the current targeting for {flag.key || "this flag"} to {envName}. Live traffic will use the saved configuration.
      </Dialog>
      <Dialog
        open={Boolean(confirmType)}
        title="Change flag type?"
        confirmLabel="Reset variations"
        danger
        onClose={() => setConfirmType(null)}
        onConfirm={() => {
          if (!confirmType) return;
          const next = emptyFlag(confirmType);
          setFlag({ ...next, key: flag.key, name: flag.name, description: flag.description });
          setConfirmType(null);
        }}
      >
        Changing type resets variations and targeting for this new flag.
      </Dialog>
      <Dialog
        open={confirmDelete}
        title={`Delete ${flag.key} in ${envName}?`}
        confirmLabel={`Delete in ${envName}`}
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await api.deleteFlag(envKey, flag.key);
          router.push(`/?env=${envKey}`);
        }}
      >
        This removes the flag from {envName}. SDKs will fall back to their default values.
      </Dialog>
      <Dialog
        open={Boolean(confirmLeave)}
        title="Leave without saving?"
        confirmLabel="Leave"
        danger
        onClose={() => setConfirmLeave(null)}
        onConfirm={() => {
          if (confirmLeave) router.push(confirmLeave);
        }}
      >
        Unsaved targeting changes will be lost.
      </Dialog>
    </div>
  );
}

function ChipList({
  label,
  values,
  onChange,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <button
            key={value}
            type="button"
            className="rounded-full border border-line bg-canvas px-2.5 py-1 font-mono text-sm"
            aria-label={`Remove ${value} from ${label}`}
            onClick={() => onChange(values.filter((item) => item !== value))}
          >
            {value} ×
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          aria-label={`Add targeting key for ${label}`}
          placeholder="user-123"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (draft.trim()) onChange([...values, draft.trim()]);
              setDraft("");
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            if (draft.trim()) onChange([...values, draft.trim()]);
            setDraft("");
          }}
        >
          Add
        </Button>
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
    <div className="grid gap-2 md:grid-cols-4">
      <Select
        aria-label="Condition type"
        data-testid="clause-type"
        value={clause.type}
        onChange={(e) => {
          const type = e.target.value;
          if (type === "attribute") {
            onChange({ type: "attribute", attribute: "plan", operator: "equals", values: ["enterprise"] });
          } else if (type === "not_in_segment") {
            onChange({ type: "not_in_segment", segmentKey: "" });
          } else {
            onChange({ type: "in_segment", segmentKey: "" });
          }
        }}
      >
        <option value="in_segment">If user is in segment</option>
        <option value="not_in_segment">If user is not in segment</option>
        <option value="attribute">If attribute</option>
      </Select>
      {clause.type === "attribute" ? (
        <>
          <Input
            aria-label="Attribute name"
            value={clause.attribute}
            onChange={(e) => onChange({ ...clause, attribute: e.target.value })}
          />
          <Select
            aria-label="Operator"
            value={clause.operator}
            onChange={(e) => onChange({ ...clause, operator: e.target.value as Operator })}
          >
            {OPERATORS.map((op) => (
              <option key={op} value={op}>
                {OPERATOR_LABELS[op]}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Attribute values"
            value={clause.values.join(", ")}
            onChange={(e) =>
              onChange({
                ...clause,
                values: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              })
            }
          />
        </>
      ) : (
        <Select
          aria-label="Segment"
          data-testid="clause-segment"
          className="md:col-span-3"
          value={clause.segmentKey}
          onChange={(e) => onChange({ ...clause, segmentKey: e.target.value })}
        >
          <option value="">Choose a segment</option>
          {segments.map((segment) => (
            <option key={segment.key} value={segment.key}>
              {segment.name ?? segment.key}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
