export function Switch({
  checked,
  onCheckedChange,
  label,
  disabled,
  testId,
}: {
  checked: boolean;
  onCheckedChange: () => void;
  label: string;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onCheckedChange}
      className="inline-flex min-h-11 min-w-[8.5rem] shrink-0 items-center gap-3 rounded-lg px-1"
    >
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-accent" : "bg-[#8b95a1]"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-panel transition-transform ${
            checked ? "translate-x-5" : "translate-x-0.5"
          }`}
        />
      </span>
      <span className="whitespace-nowrap text-sm font-medium text-ink" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
        {checked ? "Enabled" : "Disabled"}
      </span>
    </button>
  );
}
