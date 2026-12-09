import type * as React from "react";
import { cn } from "~/lib/utils";

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "border-line-strong placeholder:text-ink-3 focus-visible:border-brand focus-visible:ring-brand/20 flex field-sizing-content min-h-20 w-full rounded-[12px] border bg-surface px-3.5 py-2.5 text-sm text-ink transition-[border-color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}
