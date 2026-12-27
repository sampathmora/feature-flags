"use client";

import { useEffect, useState } from "react";
import { useEnv } from "@/components/EnvProvider";
import { api } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";

export default function AuditPage() {
  const { envKey } = useEnv();
  const [rows, setRows] = useState<AuditEntry[]>([]);

  useEffect(() => {
    void api.audit(envKey).then(setRows);
  }, [envKey]);

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-2xl font-semibold">Audit log</h1>
      <p className="text-sm text-slate-400">Chronological history of flag and segment changes in {envKey}.</p>
      <div className="rounded-xl border border-ink-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-900 text-slate-400">
            <tr>
              <th className="text-left px-4 py-3 font-medium">Time</th>
              <th className="text-left px-4 py-3 font-medium">Action</th>
              <th className="text-left px-4 py-3 font-medium">Entity</th>
              <th className="text-left px-4 py-3 font-medium">Summary</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-ink-800">
                <td className="px-4 py-3 font-mono text-xs text-slate-400">
                  {new Date(row.timestamp).toLocaleString()}
                </td>
                <td className="px-4 py-3 uppercase text-xs tracking-wide">{row.action}</td>
                <td className="px-4 py-3 font-mono text-xs">
                  {row.entityType}:{row.entityKey}
                </td>
                <td className="px-4 py-3">{row.summary}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-slate-500" colSpan={4}>
                  No changes recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
