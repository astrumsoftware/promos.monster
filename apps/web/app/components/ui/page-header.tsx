import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title?: string;
  subtitle: string;
  actions?: ReactNode;
}

export function PageHeader({ subtitle, actions }: PageHeaderProps) {
  return (
    <header className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <p className="max-w-[72ch] text-[15px] leading-relaxed text-ink-2">{subtitle}</p>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
