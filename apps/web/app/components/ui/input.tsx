import type * as React from "react";
import { cn } from "~/lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "file:text-ink placeholder:text-ink-3 selection:bg-brand-soft selection:text-ink border-line-strong flex h-10 w-full min-w-0 rounded-[12px] border bg-surface px-3.5 py-2 text-sm text-ink transition-[border-color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 focus-visible:border-brand focus-visible:ring-brand/20 focus-visible:ring-[3px]",
        className
      )}
      {...props}
    />
  );
}
