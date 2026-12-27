"use client";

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
    void api
      .flag(envKey, params.flagKey)
      .then(setFlag)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load flag"));
  }, [envKey, params.flagKey]);

  if (error) return <p className="p-6 text-rose-400">{error}</p>;
  if (!flag) return <p className="p-6 text-slate-400">Loading…</p>;
  return <FlagEditor envKey={envKey} initial={flag} />;
}
