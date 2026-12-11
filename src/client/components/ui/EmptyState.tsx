import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon, title, description, action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-3 px-5 py-10 text-center">
      <div className="grid size-[72px] place-items-center rounded-full bg-blush text-primary">
        <Icon aria-hidden="true" className="size-8" strokeWidth={1.7} />
      </div>
      <h2 className="text-[19px] font-semibold">{title}</h2>
      {description && <p className="max-w-md text-muted">{description}</p>}
      {action}
    </div>
  );
}
