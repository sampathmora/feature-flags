"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Playground } from "@/components/Playground";
import { useEnv } from "@/components/EnvProvider";
import { api } from "@/lib/api";
import type { Flag } from "@/lib/types";

export default function FlagsPage() {
  const { envKey } = useEnv();
  const [flags, setFlags] = useState<Flag[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setFlags(await api.flags(envKey));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load flags");
    }
  };

  useEffect(() => {
    void load();
  }, [envKey]);

  const filtered = useMemo(
    () =>
      flags.filter((flag) =>
        `${flag.key} ${flag.name ?? ""}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [flags, query],
  );

  return (
    <div className="grid grid-cols-[1fr_360px] min-h-screen">
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Flags</h1>
            <p className="text-sm text-slate-400">Manage targeting, rollouts, and kill switches.</p>
          </div>
          <Link
            href="/flags/new"
            data-testid="create-flag"
            className="rounded-md bg-accent px-3 py-2 text-sm font-medium"
          >
            New flag
          </Link>
        </div>
        <input
          data-testid="flag-search"
          className="w-full rounded-md border border-ink-600 bg-ink-900 px-3 py-2 text-sm"
          placeholder="Search flags"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {error && <p className="text-sm text-rose-400">{error}</p>}
        <div className="rounded-xl border border-ink-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-ink-900 text-slate-400">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Flag</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">Variations</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((flag) => (
                <tr key={flag.key} className="border-t border-ink-800 hover:bg-ink-900/60">
                  <td className="px-4 py-3">
                    <Link href={`/flags/${flag.key}`} className="font-medium hover:text-accent">
                      {flag.name ?? flag.key}
                    </Link>
                    <div className="font-mono text-xs text-slate-500">{flag.key}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full border border-ink-600 px-2 py-0.5 text-xs uppercase tracking-wide">
                      {flag.type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {flag.variations.map((variation) => (
                        <span
                          key={variation.key}
                          className="rounded-full bg-ink-800 px-2 py-0.5 text-xs font-mono"
                        >
                          {variation.key}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      data-testid={`toggle-${flag.key}`}
                      onClick={async () => {
                        await api.toggleFlag(envKey, flag.key);
                        await load();
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        flag.enabled ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {flag.enabled ? "On" : "Off"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="border-l border-ink-800 p-4">
        <Playground envKey={envKey} />
      </div>
    </div>
  );
}
