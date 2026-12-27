"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { EnvProvider, useEnv } from "./EnvProvider";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Select } from "./ui/Select";

const NAV = [
  { href: "/", label: "Flags" },
  { href: "/segments", label: "Segments" },
  { href: "/audit", label: "Audit log" },
];

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { environments, envKey, setEnvKey, environment, envName, loadError, editorDirty } = useEnv();
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingEnv, setPendingEnv] = useState<string | null>(null);

  const requestEnv = (key: string) => {
    if (key === envKey) return;
    if (editorDirty) setPendingEnv(key);
    else setEnvKey(key);
  };
  const isProd = envKey === "prod";

  const copySdkKey = async () => {
    if (!environment?.sdkKey) return;
    await navigator.clipboard.writeText(environment.sdkKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const nav = (
    <nav className="flex flex-col gap-1" aria-label="Primary">
      {NAV.map((item) => {
        const active =
          item.href === "/"
            ? pathname === "/" || pathname.startsWith("/flags")
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={`${item.href}${envKey ? `?env=${envKey}` : ""}`}
            onClick={() => setMenuOpen(false)}
            className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
              active ? "bg-[#e5f4ed] text-accent" : "text-muted hover:bg-canvas hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  const envControls = (
    <div className="space-y-2">
      <label htmlFor="env-switcher" className="text-sm font-medium text-ink">
        Environment
      </label>
      <Select
        id="env-switcher"
        data-testid="env-switcher"
        value={envKey}
        onChange={(e) => requestEnv(e.target.value)}
      >
        {environments.map((env) => (
          <option key={env.key} value={env.key}>
            {env.name}
          </option>
        ))}
      </Select>
      {environment?.configVersion ? (
        <p className="text-sm text-muted">Config version {environment.configVersion}</p>
      ) : null}
      <Button
        type="button"
        variant="secondary"
        data-testid="copy-sdk-key"
        className="w-full justify-start font-mono text-xs"
        disabled={!environment?.sdkKey}
        aria-label={`Copy ${envName} SDK key`}
        onClick={() => void copySdkKey()}
      >
        {copied ? "Copied" : environment?.sdkKey ? "Copy SDK key" : "Loading SDK key"}
      </Button>
      <p className="sr-only" role="status">
        {copied ? "SDK key copied" : ""}
      </p>
      {loadError ? <p className="text-sm text-danger">{loadError}</p> : null}
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      {isProd ? (
        <div
          data-testid="prod-banner"
          className="border-b border-[#e2b394] bg-prod-bg px-4 py-2 text-sm font-semibold text-prod-fg"
        >
          Production is live. Disables, saves, and deletes affect real traffic.
        </div>
      ) : null}
      <div className="lg:grid lg:grid-cols-[232px_1fr]">
        <aside className="hidden border-r border-line bg-surface px-4 py-5 lg:flex lg:min-h-screen lg:flex-col lg:gap-6">
          <div>
            <p className="text-lg font-semibold">Feature Flags</p>
            <p className="text-sm text-muted">OpenFeature admin</p>
          </div>
          {nav}
          <div className="mt-auto">{envControls}</div>
        </aside>
        <div className="min-w-0">
          <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
            <p className="font-semibold">Feature Flags</p>
            <Button type="button" variant="secondary" onClick={() => setMenuOpen((open) => !open)}>
              {menuOpen ? "Close" : "Menu"}
            </Button>
          </header>
          {menuOpen ? (
            <div className="space-y-4 border-b border-line bg-surface px-4 py-4 lg:hidden">
              {nav}
              {envControls}
            </div>
          ) : null}
          <main id="main" className="min-w-0">
            {children}
          </main>
        </div>
      </div>
      <Dialog
        open={Boolean(pendingEnv)}
        title="Switch environment?"
        confirmLabel="Switch environment"
        danger
        onClose={() => setPendingEnv(null)}
        onConfirm={() => {
          if (pendingEnv) setEnvKey(pendingEnv);
          setPendingEnv(null);
        }}
      >
        Unsaved flag changes will be lost if you leave {envName}.
      </Dialog>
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
