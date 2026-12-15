import { useEffect, useState } from "react";
import {
  COUNTRY_CALLING_CODES,
  isValidPhoneE164,
  normalizePhoneE164,
  splitPhoneE164,
} from "../../../shared/phone";
import { cx } from "./cx";

export interface PhoneInputProps {
  value: string;
  onChange: (nextE164: string) => void;
  required?: boolean;
  placeholder?: string;
  id?: string;
  className?: string;
  showHint?: boolean;
}

export function PhoneInput({
  value,
  onChange,
  required = false,
  placeholder = "333 1234567",
  id,
  className,
  showHint = true,
}: PhoneInputProps) {
  const [countryCode, setCountryCode] = useState<string>(() =>
    value ? splitPhoneE164(value, "+39").countryCode : "+39"
  );
  const [national, setNational] = useState<string>(() =>
    value ? splitPhoneE164(value, "+39").nationalNumber : ""
  );

  useEffect(() => {
    if (!value) {
      setNational("");
      return;
    }
    const split = splitPhoneE164(value, countryCode);
    setCountryCode(split.countryCode);
    setNational(split.nationalNumber);
  }, [value]);

  function handleCountryChange(nextCode: string) {
    setCountryCode(nextCode);
    const digits = national.replace(/\D/g, "");
    if (!digits) {
      onChange("");
      return;
    }
    const normalized = normalizePhoneE164(digits, nextCode);
    onChange(normalized || "");
  }

  function handleNationalChange(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) {
      setNational("");
      onChange("");
      return;
    }

    // Auto-detect pasted international numbers with "+" or "00"
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
      const normalized = normalizePhoneE164(trimmed, countryCode);
      if (normalized) {
        const split = splitPhoneE164(normalized, countryCode);
        setCountryCode(split.countryCode);
        setNational(split.nationalNumber);
        onChange(normalized);
        return;
      }
    }

    const digitsOnly = trimmed.replace(/\D/g, "");
    setNational(digitsOnly);
    if (!digitsOnly) {
      onChange("");
      return;
    }
    const normalized = normalizePhoneE164(digitsOnly, countryCode);
    onChange(normalized || "");
  }

  const normalizedPreview = value ? normalizePhoneE164(value, countryCode) : null;
  const hasInvalid = Boolean(value && !isValidPhoneE164(normalizedPreview));

  return (
    <div className={cx("space-y-1", className)}>
      <div className="flex gap-1.5">
        <select
          aria-label="Prefisso internazionale"
          value={countryCode}
          onChange={(e) => handleCountryChange(e.target.value)}
          className="min-h-[46px] shrink-0 rounded-input border border-field bg-card px-2 py-2 text-xs font-medium text-ink"
        >
          {COUNTRY_CALLING_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.iso} {c.code}
            </option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          required={required}
          value={national}
          onChange={(e) => handleNationalChange(e.target.value)}
          placeholder={placeholder}
          aria-invalid={hasInvalid || undefined}
          className={cx(
            "min-w-0 flex-1 min-h-[46px] rounded-input border bg-card px-3 py-2 text-sm text-ink placeholder:text-muted/70",
            hasInvalid ? "border-danger" : "border-field"
          )}
        />
      </div>
      {showHint && normalizedPreview && (
        <p className={cx("text-[11px]", hasInvalid ? "text-danger" : "text-muted")}>
          {hasInvalid
            ? `Numero incompleto (${normalizedPreview})`
            : `Formato salvato: ${normalizedPreview}`}
        </p>
      )}
    </div>
  );
}
