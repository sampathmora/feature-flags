import type { SelectHTMLAttributes } from "react";

export function Select({ className = "", style, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`min-h-11 w-full appearance-none rounded-lg border border-line bg-surface bg-[length:12px] bg-[right_12px_center] bg-no-repeat px-3 py-2 pr-9 text-sm text-ink disabled:bg-canvas ${className}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none'%3E%3Cpath d='M1 1.5 6 6.5 11 1.5' stroke='%233d4654' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E\")",
        ...style,
      }}
      {...props}
    />
  );
}
