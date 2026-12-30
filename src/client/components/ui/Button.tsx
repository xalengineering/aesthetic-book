import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "success"
  | "success-solid"
  | "danger"
  | "danger-solid"
  | "outline-danger"
  | "warning"
  | "neutral"
  | "info"
  | "whatsapp";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-strong",
  secondary: "bg-blush text-primary border-nude hover:bg-nude/50",
  success: "bg-success-bg text-success hover:brightness-95",
  "success-solid": "bg-success text-white hover:brightness-95",
  danger: "bg-danger-bg text-danger hover:brightness-95",
  "danger-solid": "bg-danger text-white hover:brightness-95",
  "outline-danger": "border-danger/30 bg-card text-danger hover:bg-danger-bg",
  warning: "bg-warning-bg text-warning hover:brightness-95",
  neutral: "bg-neutral-bg text-ink hover:brightness-95",
  info: "bg-info-bg text-info hover:brightness-95",
  whatsapp: "bg-whatsapp text-white hover:brightness-110",
};

export const buttonClass = (variant: ButtonVariant = "primary", extra?: string) =>
  cx(
    "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-button border border-transparent px-4 py-2.5 font-semibold no-underline transition-colors duration-200",
    "disabled:cursor-not-allowed disabled:opacity-60",
    VARIANTS[variant],
    extra,
  );

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

export function Button({ variant = "primary", className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...rest} />;
}
