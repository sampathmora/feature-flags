"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { FlagEditor } from "@/components/FlagEditor";
import { useEnv } from "@/components/EnvProvider";
import { api } from "@/lib/api";
import type { Flag } from "@/lib/types";

export default function FlagDetailPage() {
  const { envKey } = useEnv();
  const params = useParams<{ flagKey: string }>();
  const [flag, setFlag] = useState<Flag | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFlag(null);
    setError(null);
    void api
      .flag(envKey, params.flagKey)
      .then(setFlag)
      .catch(() => setError(`Could not load flag ${params.flagKey}.`));
  }, [envKey, params.flagKey]);

  if (error) {
    return (
      <div className="p-6">
        <p className="text-danger">{error}</p>
        <Link href={`/?env=${envKey}`} className="mt-3 inline-block text-sm font-semibold text-accent">
          Back to flags
        </Link>
      </div>
    );
  }
  if (!flag) {
    return (
      <div className="space-y-3 p-6" aria-busy="true">
        <div className="h-8 w-48 animate-pulse rounded bg-white" />
        <div className="h-40 animate-pulse rounded-2xl bg-white" />
        <p className="text-sm text-muted">Loading flag…</p>
      </div>
    );
  }
  return <FlagEditor envKey={envKey} initial={flag} />;
}
