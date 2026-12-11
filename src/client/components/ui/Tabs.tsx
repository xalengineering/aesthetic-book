import { NavLink } from "react-router";
import { cx } from "./cx";

export interface TabItem {
  to: string;
  label: string;
}

/** Tab a segmento (es. Giorno / Settimana / Mese) basate su route. */
export function Tabs({ items, label }: { items: TabItem[]; label: string }) {
  return (
    <div
      role="navigation"
      aria-label={label}
      className="flex w-full max-w-full gap-1 rounded-xl border border-line bg-card p-1 sm:w-max"
    >
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cx(
              "flex min-h-11 flex-1 items-center justify-center rounded-[9px] px-4 py-2.5 text-center font-semibold no-underline transition-colors duration-200",
              isActive ? "bg-primary text-on-primary" : "text-muted hover:bg-blush",
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </div>
  );
}

/** Variante controllata (stato locale) per selettori senza route. */
export function SegmentedControl<T extends string>({
  value, onChange, options, label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex w-full max-w-full gap-1 rounded-xl border border-line bg-card p-1 sm:w-max">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-11 flex-1 cursor-pointer rounded-[9px] px-4 py-2.5 font-semibold transition-colors duration-200",
            o.value === value ? "bg-primary text-on-primary" : "text-muted hover:bg-blush",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
