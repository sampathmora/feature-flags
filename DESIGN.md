# Design

## World

Replacement Operate console. The previous dark generic admin shell is anti-reference. This world is a light, precise flag desk: paper canvas, white work surfaces, hairline borders, one deep green accent, and a full-width Production bar.

Use scene: an engineer at a desk, often switching environments, reading targeting, and making a high-stakes disable. Light surfaces keep status color and Production chrome readable.

## Color

- Canvas `#eef1f4`
- Surface `#ffffff`
- Ink `#12151a`
- Muted `#3d4654` (must stay ≥4.5:1 on canvas and surface)
- Line `#d3dae3`
- Accent `#0b6e4f`, hover `#095c42`, on-accent `#ffffff`
- Enabled `#0b6e4f`
- Disabled `#5c6570`
- Danger `#9b2c2c`
- Production bar `#7a2e0e` on `#f6d7c3`
- Focus ring `#0b6e4f`

Primary buttons use white text on accent. Muted labels never use a gray below 4.5:1.

## Typography

One family: Source Sans 3 for UI. Source Sans 3 / ui-monospace for keys, SDK keys, and evaluation values. Fixed rem scale. No display face in labels or tables.

## Layout

- Desktop: 232px sidebar + fluid main. Playground is a collapsible drawer, not a permanent empty rail.
- Flag editor: single work column; playground drawer on saved flags only.
- Phone: top bar, overlay nav, stacked lists, no horizontal overflow.
- Production: persistent banner above the main work area.

## Components

Shared primitives live in `apps/web/components/ui/`: Button, Field, Select, Switch, Dialog, Badge.

Kill switch is a labeled switch plus confirm dialog. State text and action are separate.

Targeting rules read as sentences. Variations use labeled columns. Boolean values use a segmented True/False control. Overrides are chips. Rollouts use a stacked percentage bar plus numeric fields that must total 100.

## Motion

150–200ms state transitions only: drawer, dialog, switch. No page-load choreography.

## Voice

Sentence case. Controls name the action: “Disable in Production”, “Save to Staging”. Evaluation reasons are plain language, with the machine reason available as secondary text.
