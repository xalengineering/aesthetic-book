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
  error?: string;
  autoComplete?: string;
}

export function PhoneInput({
  value,
  onChange,
  required = false,
  placeholder = "333 1234567",
  id,
  className,
  showHint = true,
  error,
  autoComplete = "tel",
}: PhoneInputProps) {
  const [countryCode, setCountryCode] = useState<string>(() =>
    value ? splitPhoneE164(value, "+39").countryCode : "+39"
  );
  const [national, setNational] = useState<string>(() =>
    value ? splitPhoneE164(value, "+39").nationalNumber : ""
  );
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!value) {
      setTouched(false);
      // Non azzerare mentre l'utente sta digitando un prefisso iniziale come "+" o "00"
      setNational((prev) => {
        const trimmed = prev.trim();
        if (trimmed === "+" || trimmed === "0" || trimmed === "00") {
          return prev;
        }
        return "";
      });
      return;
    }
    const currentNormalized = normalizePhoneE164(national, countryCode);
    if (currentNormalized === value) {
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
    const sanitized = raw.replace(/[^\d+\s-]/g, "");
    const trimmed = sanitized.trim();
    if (!trimmed) {
      setNational("");
      onChange("");
      return;
    }

    // Consenti digitazione progressiva di "+" o "00" senza cancellarli
    if (trimmed === "+" || trimmed === "0" || trimmed === "00") {
      setNational(trimmed);
      onChange("");
      return;
    }

    // Auto-detect pasted international numbers with "+" or "00"
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
      const normalized = normalizePhoneE164(trimmed, countryCode);
      if (normalized) {
        if (isValidPhoneE164(normalized)) {
          const split = splitPhoneE164(normalized, countryCode);
          setCountryCode(split.countryCode);
          setNational(split.nationalNumber);
        } else {
          setNational(sanitized);
        }
        onChange(normalized);
        return;
      }
      setNational(sanitized);
      onChange("");
      return;
    }

    setNational(sanitized);
    const digitsOnly = trimmed.replace(/\D/g, "");
    if (!digitsOnly) {
      onChange("");
      return;
    }
    const normalized = normalizePhoneE164(digitsOnly, countryCode);
    onChange(normalized || "");
  }

  const normalizedPreview = value ? normalizePhoneE164(value, countryCode) : null;
  const incompleteAfterTouch = Boolean(
    touched && value && !isValidPhoneE164(normalizedPreview)
  );
  const hasInvalid = Boolean(error || incompleteAfterTouch);
  const messageId = id ? `${id}-msg` : undefined;
  const showsHint = showHint && !error && Boolean(normalizedPreview);
  const describedBy = error || showsHint ? messageId : undefined;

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
          autoComplete={autoComplete}
          required={required}
          value={national}
          onChange={(e) => handleNationalChange(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder={placeholder}
          aria-invalid={hasInvalid || undefined}
          aria-describedby={describedBy}
          className={cx(
            "min-w-0 flex-1 min-h-[46px] rounded-input border bg-card px-3 py-2 text-sm text-ink placeholder:text-muted",
            hasInvalid ? "border-danger" : "border-field"
          )}
        />
      </div>
      {error && (
        <small id={messageId} role="alert" className="block text-xs text-danger">
          {error}
        </small>
      )}
      {showsHint && normalizedPreview && (
        <p
          id={messageId}
          className={cx("text-xs", incompleteAfterTouch ? "text-danger" : "text-muted")}
        >
          {incompleteAfterTouch
            ? `Numero incompleto (${normalizedPreview})`
            : `Formato salvato: ${normalizedPreview}`}
        </p>
      )}
    </div>
  );
}
