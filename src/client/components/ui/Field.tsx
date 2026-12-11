import { useId } from "react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "./cx";

const CONTROL =
  "w-full min-h-[46px] rounded-input border border-field bg-card px-3 py-2.5 text-ink placeholder:text-muted/70 disabled:bg-neutral-bg disabled:text-muted";

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}

/** Label visibile sopra il campo, hint e errore collegati via aria. */
function FieldShell({ label, hint, error, className, children }: FieldShellProps) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cx("grid gap-1.5", className)}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && !error && (
        <small id={`${id}-hint`} className="text-muted">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-err`} role="alert" className="text-danger">
          {error}
        </small>
      )}
    </div>
  );
}

type Shared = { label: string; hint?: string; error?: string; wrapperClassName?: string };

export function TextField({
  label, hint, error, wrapperClassName, className, ...rest
}: Shared & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined}
          className={cx(CONTROL, invalid && "border-danger", className)} {...rest} />
      )}
    </FieldShell>
  );
}

export function SelectField({
  label, hint, error, wrapperClassName, className, children, ...rest
}: Shared & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined}
          className={cx(CONTROL, invalid && "border-danger", className)} {...rest}>
          {children}
        </select>
      )}
    </FieldShell>
  );
}

export function TextAreaField({
  label, hint, error, wrapperClassName, className, ...rest
}: Shared & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={wrapperClassName}>
      {({ id, describedBy, invalid }) => (
        <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined}
          className={cx(CONTROL, "min-h-24", invalid && "border-danger", className)} {...rest} />
      )}
    </FieldShell>
  );
}
