# Feature Flags

OpenFeature-backed feature toggle system with a custom backend, reusable segments, user-context targeting, and an admin dashboard.

## Architecture

```
┌─────────────────────┐     ┌──────────────────────────┐
│  examples/demo-app  │     │        apps/web          │
│  OpenFeature client │     │  Admin dashboard         │
└──────────┬──────────┘     └────────────┬─────────────┘
           │                             │
           ▼                             ▼
┌─────────────────────────────────────────────────────┐
│ packages/openfeature-provider                       │
│  CustomFeatureFlagProvider (server)                 │
│  CustomWebFeatureFlagProvider (web)                 │
└──────────┬──────────────────────────────────────────┘
           │  GET /sdk/config  ·  SSE /sdk/stream
           ▼
┌─────────────────────────────────────────────────────┐
│ apps/api   Fastify + Drizzle + SQLite               │
│  Admin CRUD · SDK snapshot · evaluation playground  │
└──────────┬──────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────┐
│ packages/evaluator                                  │
│  Pure, deterministic boolean/string evaluation      │
└─────────────────────────────────────────────────────┘
```

- **`packages/evaluator`** — kill switch, individual targets, ordered rules, segments, sticky SHA-256 percentage rollouts.
- **`packages/openfeature-provider`** — local evaluation with ETag caching, SSE live updates, polling fallback, and optional remote evaluation.
- **`apps/api`** — environments (`dev` / `staging` / `prod`), flags, segments, audit log, SDK endpoints.
- **`apps/web`** — LaunchDarkly-style dashboard with a live evaluation playground. On Vercel it also serves `/api/v1/*` from an ephemeral in-memory store so the dashboard can run without `apps/api`.
- **`examples/demo-app`** — Node process that prints live OpenFeature evaluations.

SQLite is the default store for `apps/api`. Schema columns are text/integer/JSON so Postgres is a driver-and-dialect swap. The Vercel dashboard uses a process-local in-memory store seeded with the same environments, flags, and segments; data resets on cold start.

## Quick start

```bash
pnpm install
pnpm dev
```

- Dashboard: http://localhost:3000
- API: http://localhost:4000
- Health: http://localhost:4000/health

`pnpm --filter @feature-flags/web dev` points the dashboard at `NEXT_PUBLIC_API_URL` (default `http://localhost:4000`). Production / `next start` uses same-origin `/api/v1/*` when that variable is unset.

## Deploy on Vercel

The dashboard can run as a single Next.js project with no separate API or database.

1. Import `sampathmora/feature-flags`.
2. Set **Root Directory** to `apps/web`.
3. Leave **Framework Preset** as Next.js.
4. Install Command: `pnpm install --frozen-lockfile` (or leave the default; Vercel detects the pnpm workspace).
5. Build Command: `pnpm build` (or leave the default Next.js build).
6. Do **not** set `NEXT_PUBLIC_API_URL` unless you want the UI to call an external `apps/api` host.

Storage is ephemeral and in-memory. Flag edits survive only for the life of a warm serverless instance.

In another terminal:

```bash
pnpm --filter @feature-flags/demo-app start
```

Toggle `new-checkout` in the dashboard and watch the demo process print the new evaluation.

## Tests

```bash
pnpm test          # evaluator, provider, and API tests
pnpm test:e2e      # Playwright dashboard flow
pnpm typecheck
pnpm lint
pnpm build
```

## OpenFeature SDK

```ts
import { OpenFeature } from "@openfeature/server-sdk";
import { CustomFeatureFlagProvider } from "@feature-flags/openfeature-provider";

await OpenFeature.setProviderAndWait(
  new CustomFeatureFlagProvider({
    sdkKey: process.env.SDK_KEY!,
    baseUrl: "http://localhost:4000",
  }),
);

const client = OpenFeature.getClient();
const checkout = await client.getBooleanDetails("new-checkout", false, {
  targetingKey: "user-123",
  plan: "beta",
});
const theme = await client.getStringDetails("onboarding-theme", "control", {
  targetingKey: "user-123",
});
```

Web apps can register `CustomWebFeatureFlagProvider` from the same package. Call `OpenFeature.setContext()` and the provider's `onContextChange` handler re-evaluates against the cached snapshot.

## Evaluation order

1. Kill switch (`enabled === false`) → `offVariation` (`DISABLED`)
2. Individual `targetingKey` overrides → `TARGETING_MATCH`
3. Ordered targeting rules (segments and/or attributes) → `TARGETING_MATCH` or `SPLIT`
4. Default fallthrough → `DEFAULT` or `SPLIT`

Percentage rollouts hash `${flagKey}:${targetingKey}` with SHA-256 and take the result modulo 100000, so assignment is sticky.

Segment excludes win over includes and rules. Clauses inside a rule are AND; rules inside a segment are OR.

## API reference

### Admin

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/environments` | List environments and SDK keys |
| `POST` | `/api/v1/environments` | Create an environment `{ key, name }` |
| `GET` | `/api/v1/environments/:envKey/flags` | List flags |
| `POST` | `/api/v1/environments/:envKey/flags` | Create a flag |
| `GET` | `/api/v1/environments/:envKey/flags/:flagKey` | Get a flag |
| `PATCH` | `/api/v1/environments/:envKey/flags/:flagKey` | Update a flag |
| `POST` | `/api/v1/environments/:envKey/flags/:flagKey/toggle` | Flip the kill switch |
| `DELETE` | `/api/v1/environments/:envKey/flags/:flagKey` | Delete a flag |
| `GET` | `/api/v1/environments/:envKey/segments` | List segments |
| `POST` | `/api/v1/environments/:envKey/segments` | Create a segment |
| `PATCH` | `/api/v1/environments/:envKey/segments/:segmentKey` | Update a segment |
| `DELETE` | `/api/v1/environments/:envKey/segments/:segmentKey` | Delete a segment |
| `GET` | `/api/v1/environments/:envKey/audit` | Audit log |

### SDK and evaluation

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/sdk/config` | Snapshot of flags + segments. `Authorization: Bearer <sdkKey>`. Supports `If-None-Match` / `304`. |
| `GET` | `/api/v1/sdk/stream` | Server-Sent Events for config updates. Same SDK key auth. |
| `POST` | `/api/v1/evaluate` | Evaluate one flag (`flagKey` + `context`) or all flags. Returns value, variant, reason, and match explanation. |

## Workspace layout

```
packages/evaluator
packages/openfeature-provider
apps/api
apps/web
examples/demo-app
```
