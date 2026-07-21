import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  tourId?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  tourId,
}: PageHeaderProps) {
  return (
    <header
      className="mb-8 flex flex-col gap-4 border-b border-[var(--line)] pb-6 sm:flex-row sm:items-end sm:justify-between"
      data-tour={tourId}
    >
      <div className="min-w-0 max-w-2xl">
        {eyebrow && (
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            {eyebrow}
          </p>
        )}
        <h1
          className="mt-1 text-[1.75rem] font-semibold tracking-tight text-[var(--ink)] sm:text-[2rem]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--muted)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
