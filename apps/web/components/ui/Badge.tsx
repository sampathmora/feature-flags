export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "on" | "off" | "prod";
}) {
  const styles = {
    neutral: "border-line bg-canvas text-ink",
    on: "border-[#b7d8c8] bg-[#e5f4ed] text-[#0b6e4f]",
    off: "border-line bg-[#eef1f4] text-muted",
    prod: "border-[#e2b394] bg-prod-bg text-prod-fg",
  }[tone];
  return (
    <span className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 text-xs font-medium ${styles}`}>
      {children}
    </span>
  );
}
