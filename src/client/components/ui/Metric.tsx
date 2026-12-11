import { cx } from "./cx";

/** Tile numerico (blush, oppure traslucido dentro una Card `hero`). */
export function Metric({
  label, value, onHero = false, className,
}: {
  label: string;
  value: string | number;
  onHero?: boolean;
  className?: string;
}) {
  return (
    <div className={cx("rounded-xl p-3 sm:p-4", onHero ? "bg-white/10" : "bg-blush", className)}>
      <strong className="block text-xl sm:text-[26px]">{value}</strong>
      <small className={onHero ? "text-on-primary" : "text-muted"}>{label}</small>
    </div>
  );
}

/** Barra di avanzamento (0–100). */
export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className="h-2 overflow-hidden rounded-full bg-white/30"
    >
      <span className="block h-full bg-nude" style={{ width: `${pct}%` }} />
    </div>
  );
}
