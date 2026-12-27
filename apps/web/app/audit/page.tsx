"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useEnv } from "@/components/EnvProvider";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";

export default function AuditPage() {
  const { envKey, envName } = useEnv();
  const [rows, setRows] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    void api
      .audit(envKey)
      .then((data) => {
        setRows(data);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the audit log. Retry."))
      .finally(() => setLoading(false));
  }, [envKey]);

  return (
    <div className="mx-auto max-w-[1100px] space-y-4 p-4 lg:p-6">
      <div>
        <h1 className="text-2xl font-semibold">Audit log</h1>
        <p className="text-sm text-muted">Newest changes in {envName} appear first.</p>
      </div>
      {loading ? <p className="text-sm text-muted">Loading audit log…</p> : null}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        {!loading && !error && rows.length === 0 ? (
          <p className="p-6 text-sm text-muted">
            Flag and segment changes in {envName} appear here. Toggle or save a flag to create the first entry.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id} className="grid gap-2 p-4 md:grid-cols-[240px_120px_1fr]">
                <p className="whitespace-nowrap font-mono text-sm text-muted">{new Date(row.timestamp).toLocaleString()}</p>
                <div>
                  <Badge>{row.action}</Badge>
                </div>
                <div>
                  {row.entityType === "flag" ? (
                    <Link href={`/flags/${row.entityKey}?env=${envKey}`} className="font-semibold hover:text-accent">
                      {row.entityKey}
                    </Link>
                  ) : (
                    <Link href={`/segments?env=${envKey}`} className="font-semibold hover:text-accent">
                      {row.entityKey}
                    </Link>
                  )}
                  <p className="text-sm text-muted">{row.summary}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
