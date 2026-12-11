import type { HTMLAttributes } from "react";
import { cx } from "./cx";

export type TagTone = "primary" | "success" | "danger" | "warning" | "info" | "neutral";

const TONES: Record<TagTone, string> = {
  primary: "bg-blush text-primary",
  success: "bg-success-bg text-success",
  danger: "bg-danger-bg text-danger",
  warning: "bg-warning-bg text-warning",
  info: "bg-info-bg text-info",
  neutral: "bg-neutral-bg text-ink",
};

export function Tag({ tone = "neutral", className, ...rest }: HTMLAttributes<HTMLSpanElement> & { tone?: TagTone }) {
  return (
    <span
      className={cx("inline-block rounded-full px-2.5 py-1 text-xs font-semibold", TONES[tone], className)}
      {...rest}
    />
  );
}
