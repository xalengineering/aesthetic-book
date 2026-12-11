import type { ReactNode } from "react";

export function PageHeader({
  eyebrow, title, description, actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid gap-1">
        {eyebrow && (
          <p className="text-[11px] font-bold uppercase tracking-[1.6px] text-primary">{eyebrow}</p>
        )}
        <h1 className="font-display text-[clamp(28px,4vw,40px)] font-semibold leading-tight tracking-tight">
          {title}
        </h1>
        {description && <p className="text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
