"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Environment } from "@/lib/types";

interface EnvContextValue {
  environments: Environment[];
  envKey: string;
  environment?: Environment;
  envName: string;
  setEnvKey: (key: string) => void;
  refresh: () => Promise<void>;
  loadError: string | null;
  editorDirty: boolean;
  setEditorDirty: (dirty: boolean) => void;
}

const EnvContext = createContext<EnvContextValue | undefined>(undefined);

function readStoredEnv(): string {
  if (typeof window === "undefined") return "dev";
  return new URLSearchParams(window.location.search).get("env") || sessionStorage.getItem("ff-env") || "dev";
}

export function EnvProvider({ children }: { children: React.ReactNode }) {
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [envKey, setEnvKeyState] = useState("dev");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);

  const persist = (key: string) => {
    setEnvKeyState(key);
    sessionStorage.setItem("ff-env", key);
    const url = new URL(window.location.href);
    url.searchParams.set("env", key);
    window.history.replaceState({}, "", url);
  };

  const refresh = async () => {
    try {
      const rows = await api.environments();
      setEnvironments(rows);
      setLoadError(null);
      const stored = readStoredEnv();
      if (rows.some((row) => row.key === stored)) persist(stored);
      else if (rows[0]) persist(rows[0].key);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load environments");
    }
  };

  useEffect(() => {
    setEnvKeyState(readStoredEnv());
    void refresh();
  }, []);

  const environment = environments.find((e) => e.key === envKey);
  const value = useMemo(
    () => ({
      environments,
      envKey,
      environment,
      envName: environment?.name ?? envKey,
      setEnvKey: persist,
      refresh,
      loadError,
      editorDirty,
      setEditorDirty,
    }),
    [environments, envKey, environment, loadError, editorDirty],
  );

  return <EnvContext.Provider value={value}>{children}</EnvContext.Provider>;
}

export function useEnv() {
  const ctx = useContext(EnvContext);
  if (!ctx) throw new Error("useEnv must be used within EnvProvider");
  return ctx;
}
