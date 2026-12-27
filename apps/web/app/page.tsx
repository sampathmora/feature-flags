"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Playground } from "@/components/Playground";
import { useEnv } from "@/components/EnvProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { api } from "@/lib/api";
import { targetingSummary } from "@/lib/copy";
import type { Flag } from "@/lib/types";

export default function FlagsPage() {
  const { envKey, envName } = useEnv();
  const [flags, setFlags] = useState<Flag[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Flag | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    try {
      setFlags(await api.flags(envKey));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load flags. Retry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    void load();
  }, [envKey]);

  const filtered = useMemo(
    () =>
      flags.filter((flag) => {
        const haystack = `${flag.key} ${flag.name ?? ""} ${flag.description ?? ""} ${flag.variations.map((v) => v.key).join(" ")}`.toLowerCase();
        const matchesQuery = haystack.includes(query.toLowerCase());
        const matchesStatus = status === "all" || (status === "on" ? flag.enabled : !flag.enabled);
        const matchesType = type === "all" || flag.type === type;
        return matchesQuery && matchesStatus && matchesType;
      }),
    [flags, query, status, type],
  );

  const confirmToggle = async () => {
    if (!pending) return;
    setBusyKey(pending.key);
    try {
      const updated = await api.toggleFlag(envKey, pending.key);
      setNotice(`${updated.name ?? updated.key} is now ${updated.enabled ? "enabled" : "disabled"} in ${envName}.`);
      setPending(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not update ${pending.key}. Retry.`);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="mx-auto grid max-w-[1400px] gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:p-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Flags</h1>
            <p className="text-sm text-muted">See serving state, targeting, and kill switches for {envName}.</p>
          </div>
          <Link href={`/flags/new?env=${envKey}`} data-testid="create-flag">
            <Button type="button">New flag</Button>
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_160px_160px_auto]">
          <div>
            <label htmlFor="flag-search" className="mb-1.5 block text-sm font-medium">
              Search flags
            </label>
            <Input
              id="flag-search"
              data-testid="flag-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="flag-status" className="mb-1.5 block text-sm font-medium">
              Status
            </label>
            <Select id="flag-status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All</option>
              <option value="on">Enabled</option>
              <option value="off">Disabled</option>
            </Select>
          </div>
          <div>
            <label htmlFor="flag-type-filter" className="mb-1.5 block text-sm font-medium">
              Type
            </label>
            <Select id="flag-type-filter" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="all">All</option>
              <option value="boolean">Boolean</option>
              <option value="string">String</option>
            </Select>
          </div>
          {query ? (
            <div className="flex items-end">
              <Button type="button" variant="secondary" onClick={() => setQuery("")}>
                Clear search
              </Button>
            </div>
          ) : null}
        </div>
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
        <div className="rounded-2xl border border-line bg-surface">
          {loading ? (
            <div className="space-y-3 p-4" aria-busy="true">
              <div className="h-12 animate-pulse rounded-lg bg-canvas" />
              <div className="h-12 animate-pulse rounded-lg bg-canvas" />
              <div className="h-12 animate-pulse rounded-lg bg-canvas" />
              <p className="text-sm text-muted">Loading flags…</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6 text-sm text-muted">
              {flags.length === 0
                ? "No flags in this environment yet. Create a flag to start targeting users."
                : `No flags match “${query}”. Clear search or change the filters.`}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {filtered.map((flag) => (
                <li key={flag.key} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] md:items-center">
                  <div>
                    <Link href={`/flags/${flag.key}?env=${envKey}`} className="font-semibold hover:text-accent">
                      {flag.name ?? flag.key}
                    </Link>
                    <div className="font-mono text-sm text-muted">{flag.key}</div>
                    <p className="mt-1 text-sm text-muted">{targetingSummary(flag)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge>{flag.type === "boolean" ? "Boolean" : "String"}</Badge>
                    {flag.variations.map((variation) => (
                      <Badge key={variation.key}>{variation.name ?? variation.key}</Badge>
                    ))}
                  </div>
                  <Switch
                    checked={flag.enabled}
                    disabled={busyKey === flag.key}
                    testId={`toggle-${flag.key}`}
                    label={`${flag.enabled ? "Disable" : "Enable"} ${flag.name ?? flag.key} in ${envName}`}
                    onCheckedChange={() => setPending(flag)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="lg:sticky lg:top-6">
        <Playground envKey={envKey} envName={envName} flags={flags} />
      </div>
      <Dialog
        open={Boolean(pending)}
        title={pending?.enabled ? `Disable in ${envName}?` : `Enable in ${envName}?`}
        confirmLabel={pending?.enabled ? `Disable in ${envName}` : `Enable in ${envName}`}
        danger={Boolean(pending?.enabled)}
        confirmTestId="confirm-toggle"
        onClose={() => setPending(null)}
        onConfirm={() => void confirmToggle()}
      >
        {pending?.enabled
          ? `${pending.name ?? pending.key} will serve the off variation to everyone in ${envName}.`
          : `${pending?.name ?? pending?.key} will start evaluating targeting rules in ${envName}.`}
      </Dialog>
    </div>
  );
}
