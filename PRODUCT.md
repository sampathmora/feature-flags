# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are developers and operators who manage feature flags for applications that evaluate those flags through OpenFeature. They work in a browser admin console, switching among Development, Staging, and Production, and they need to know immediately which environment they are changing.

Secondary users are the same engineers during an incident: they need to find a flag, understand who currently receives which variation, and disable it without guessing.

Inferred from the repository brief and the current dashboard routes: no separate interview round was run because the user already specified the product, the redesign goal, and the safety requirements.

## Product Purpose

This product is an OpenFeature-backed feature flag system. It stores flags and reusable segments, evaluates boolean and string flags against a user context, and gives operators a dashboard to create, target, toggle, and audit those flags.

Success means an operator can see a flag’s serving state, change targeting safely, evaluate a user in the playground, and trust that Production changes are deliberate.

## Positioning

Evaluation is local and deterministic: the same targeting key and flag key always land in the same percentage bucket. Segments, individual overrides, ordered rules, and a kill switch are first-class. The admin console talks to a custom backend rather than a third-party flag vendor.

## Operating Context

Operators run the dashboard against a local or hosted API. Environments are `dev`, `staging`, and `prod`, each with its own SDK key. SDKs fetch a snapshot, listen for live updates, and evaluate in process. The playground is used to answer “what does this user get, and why?”

## Capabilities and Constraints

Confirmed capabilities:
- Boolean and string flags with named variations
- Kill switch that serves the off variation
- Individual targeting-key overrides
- Ordered targeting rules using segments and attribute clauses
- Percentage rollouts
- Reusable segments with includes, excludes, and attribute rules
- Audit log of create, update, toggle, and delete
- Live evaluation playground

Constraints:
- Dashboard talks to the existing REST API
- Evaluation order and OpenFeature resolution details stay as implemented
- New flags should start disabled so a half-built flag does not serve the on variation

Undecided:
- Authentication for the admin API
- Multi-user actor identity in the audit log

## Brand Commitments

Product name: Feature Flags. Voice is direct and operational. No existing logo or locked palette.

Binding redesign request: sleek, simple, elegant, modern; production safety first; full restyle; all critique findings addressed.

## Evidence on Hand

- Seeded flags: `new-checkout`, `onboarding-theme`, `ai-assistant-banner`
- Seeded segments: `beta-testers`, `enterprise-customers`
- Demo app in `examples/demo-app`
- No customer testimonials, press, or production screenshots to invent

## Product Principles

1. Production changes are explicit. Environment, blast radius, and confirmation come before a toggle or delete.
2. The flags list must explain serving state without opening the editor.
3. Evaluation results tell the truth: saved versus draft, success versus error, reason in plain language.
4. The console stays scannable. Decoration never outranks status, targeting, or the next safe action.
5. Every control has a name, a state, and a recovery path.

## Accessibility & Inclusion

Target WCAG AA: 4.5:1 text contrast, labeled controls, keyboard operation, visible focus, live regions for async results, and a layout that remains usable at 390px and 200% zoom.
