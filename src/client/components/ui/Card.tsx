import type { HTMLAttributes } from "react";
import { cx } from "./cx";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** `hero` = riquadro pieno primary (KPI). */
  tone?: "default" | "hero" | "selected";
}

const TONES = {
  default: "bg-card border-line text-ink",
  hero: "bg-primary border-primary text-on-primary",
  selected: "bg-blush border-nude text-ink",
};

export function Card({ tone = "default", className, ...rest }: CardProps) {
  return (
    <div
      className={cx("rounded-card border p-4 shadow-card sm:p-5", TONES[tone], className)}
      {...rest}
    />
  );
}
