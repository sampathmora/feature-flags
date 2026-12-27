import type { Flag, Segment } from "../src/index.js";

export function booleanFlag(overrides: Partial<Flag> = {}): Flag {
  return {
    key: "new-checkout",
    name: "New checkout",
    type: "boolean",
    enabled: true,
    variations: [
      { key: "on", value: true, name: "On" },
      { key: "off", value: false, name: "Off" },
    ],
    offVariation: "off",
    fallthrough: { type: "variation", variationKey: "off" },
    targets: {},
    rules: [],
    ...overrides,
  };
}

export function stringFlag(overrides: Partial<Flag> = {}): Flag {
  return {
    key: "onboarding-theme",
    name: "Onboarding theme",
    type: "string",
    enabled: true,
    variations: [
      { key: "control", value: "control" },
      { key: "variant-a", value: "variant-a" },
      { key: "variant-b", value: "variant-b" },
    ],
    offVariation: "control",
    fallthrough: { type: "variation", variationKey: "control" },
    targets: {},
    rules: [],
    ...overrides,
  };
}

export function segment(overrides: Partial<Segment> = {}): Segment {
  return {
    key: "beta-testers",
    name: "Beta testers",
    includedKeys: [],
    excludedKeys: [],
    rules: [],
    ...overrides,
  };
}
