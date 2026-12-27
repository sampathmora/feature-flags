"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Environment } from "@/lib/types";

interface EnvContextValue {
  environments: Environment[];
  envKey: string;
  environment?: Environment;
  setEnvKey: (key: string) => void;
  refresh: () => Promise<void>;
}

const EnvContext = createContext<EnvContextValue | undefined>(undefined);

export function EnvProvider({ children }: { children: React.ReactNode }) {
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [envKey, setEnvKey] = useState("dev");

  const refresh = async () => {
    const rows = await api.environments();
    setEnvironments(rows);
    if (!rows.some((row) => row.key === envKey) && rows[0]) {
      setEnvKey(rows[0].key);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const value = useMemo(
    () => ({
      environments,
      envKey,
      environment: environments.find((e) => e.key === envKey),
      setEnvKey,
      refresh,
    }),
    [environments, envKey],
  );

  return <EnvContext.Provider value={value}>{children}</EnvContext.Provider>;
}

export function useEnv() {
  const ctx = useContext(EnvContext);
  if (!ctx) throw new Error("useEnv must be used within EnvProvider");
  return ctx;
}
