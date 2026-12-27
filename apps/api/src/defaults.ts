import type { Flag, FlagType, ServeConfig, Variation } from "@feature-flags/evaluator";

export function defaultVariations(type: FlagType): Variation[] {
  if (type === "boolean") {
    return [
      { key: "on", value: true, name: "On" },
      { key: "off", value: false, name: "Off" },
    ];
  }
  return [
    { key: "control", value: "control", name: "Control" },
    { key: "variant-a", value: "variant-a", name: "Variant A" },
  ];
}

export function defaultOffVariation(type: FlagType): string {
  return type === "boolean" ? "off" : "control";
}

export function defaultFallthrough(type: FlagType): ServeConfig {
  return { type: "variation", variationKey: defaultOffVariation(type) };
}

export function normalizeFlagInput(
  body: Partial<Flag> & { key: string; type: FlagType; name?: string },
): Flag {
  const variations = body.variations?.length ? body.variations : defaultVariations(body.type);
  return {
    key: body.key,
    name: body.name ?? body.key,
    description: body.description ?? "",
    type: body.type,
    enabled: body.enabled ?? false,
    variations,
    offVariation: body.offVariation ?? defaultOffVariation(body.type),
    fallthrough: body.fallthrough ?? defaultFallthrough(body.type),
    targets: body.targets ?? {},
    rules: body.rules ?? [],
  };
}
