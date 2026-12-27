"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { EnvProvider, useEnv } from "./EnvProvider";

const NAV = [
  { href: "/", label: "Flags" },
  { href: "/segments", label: "Segments" },
  { href: "/audit", label: "Audit log" },
];

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { environments, envKey, setEnvKey, environment } = useEnv();

  const copySdkKey = async () => {
    if (!environment?.sdkKey) return;
    await navigator.clipboard.writeText(environment.sdkKey);
  };

  return (
    <div className="min-h-screen grid grid-cols-[240px_1fr]">
      <aside className="border-r border-ink-700 bg-ink-900 px-4 py-5 flex flex-col gap-6">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-slate-500">OpenFeature</div>
          <div className="text-lg font-semibold mt-1">Feature Flags</div>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-3 py-2 text-sm ${
                  active ? "bg-ink-700 text-white" : "text-slate-400 hover:bg-ink-800 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2">
          <label className="text-xs text-slate-500">Environment</label>
          <select
            data-testid="env-switcher"
            className="w-full rounded-md border border-ink-600 bg-ink-800 px-2 py-2 text-sm"
            value={envKey}
            onChange={(e) => setEnvKey(e.target.value)}
          >
            {environments.map((env) => (
              <option key={env.key} value={env.key}>
                {env.key}
              </option>
            ))}
          </select>
          <button
            type="button"
            data-testid="copy-sdk-key"
            onClick={() => void copySdkKey()}
            className="w-full rounded-md border border-ink-600 bg-ink-800 px-2 py-2 text-left text-xs font-mono text-slate-300 hover:border-accent"
            title={environment?.sdkKey}
          >
            {environment?.sdkKey ? `${environment.sdkKey.slice(0, 18)}…` : "Loading SDK key"}
          </button>
        </div>
      </aside>
      <main className="min-w-0 bg-ink-950">{children}</main>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <EnvProvider>
      <ShellInner>{children}</ShellInner>
    </EnvProvider>
  );
}
