export interface CountryCallingCode {
  code: string;
  label: string;
  iso: string;
}

export const COUNTRY_CALLING_CODES: CountryCallingCode[] = [
  { code: "+39", label: "Italia (+39)", iso: "IT" },
  { code: "+41", label: "Svizzera (+41)", iso: "CH" },
  { code: "+378", label: "San Marino (+378)", iso: "SM" },
  { code: "+33", label: "Francia (+33)", iso: "FR" },
  { code: "+49", label: "Germania (+49)", iso: "DE" },
  { code: "+34", label: "Spagna (+34)", iso: "ES" },
  { code: "+44", label: "Regno Unito (+44)", iso: "GB" },
  { code: "+1", label: "USA / Canada (+1)", iso: "US" },
  { code: "+40", label: "Romania (+40)", iso: "RO" },
  { code: "+355", label: "Albania (+355)", iso: "AL" },
  { code: "+212", label: "Marocco (+212)", iso: "MA" },
  { code: "+32", label: "Belgio (+32)", iso: "BE" },
  { code: "+31", label: "Paesi Bassi (+31)", iso: "NL" },
  { code: "+43", label: "Austria (+43)", iso: "AT" },
  { code: "+351", label: "Portogallo (+351)", iso: "PT" },
  { code: "+48", label: "Polonia (+48)", iso: "PL" },
  { code: "+380", label: "Ucraina (+380)", iso: "UA" },
];

const SORTED_COUNTRY_CODES = [...COUNTRY_CALLING_CODES].sort(
  (a, b) => b.code.length - a.code.length
);

function normalizeDefaultCode(defaultCountryCode: string): string {
  const digits = defaultCountryCode.replace(/\D/g, "");
  return digits ? `+${digits}` : "+39";
}

/**
 * Normalize a phone number into E.164 (e.g. "+393331234567" or "+390536123456").
 * Defaults local numbers (Italian mobile "3..." and landlines "0...") to `defaultCountryCode` ("+39").
 */
export function normalizePhoneE164(
  input: string | null | undefined,
  defaultCountryCode = "+39"
): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const cleaned = trimmed.replace(/[^\d+]/g, "");
  if (!cleaned) return null;

  if (cleaned.startsWith("+")) {
    const digits = cleaned.slice(1).replace(/\+/g, "");
    return digits ? `+${digits}` : null;
  }

  const digitsOnly = cleaned.replace(/\+/g, "");
  if (!digitsOnly) return null;

  if (digitsOnly.startsWith("00")) {
    const intl = digitsOnly.slice(2);
    return intl ? `+${intl}` : null;
  }

  const prefix = normalizeDefaultCode(defaultCountryCode);

  // Handle pasted Italian numbers with country prefix but without "+" (e.g. "393331234567" or "390536123456")
  if (
    prefix === "+39" &&
    digitsOnly.startsWith("39") &&
    (digitsOnly.length === 11 || digitsOnly.length === 12) &&
    (digitsOnly[2] === "3" || digitsOnly[2] === "0")
  ) {
    return `+${digitsOnly}`;
  }

  return `${prefix}${digitsOnly}`;
}

export function isValidPhoneE164(phone: string | null | undefined): boolean {
  return Boolean(phone && /^\+[1-9]\d{6,14}$/.test(phone));
}

export function splitPhoneE164(
  phoneE164: string | null | undefined,
  defaultCountryCode = "+39"
): { countryCode: string; nationalNumber: string } {
  const fallback = normalizeDefaultCode(defaultCountryCode);
  if (!phoneE164) {
    return { countryCode: fallback, nationalNumber: "" };
  }
  const normalized = normalizePhoneE164(phoneE164, fallback);
  if (!normalized) {
    return { countryCode: fallback, nationalNumber: "" };
  }
  const matched = SORTED_COUNTRY_CODES.find((c) => normalized.startsWith(c.code));
  if (matched) {
    return {
      countryCode: matched.code,
      nationalNumber: normalized.slice(matched.code.length),
    };
  }
  return {
    countryCode: fallback,
    nationalNumber: normalized.startsWith("+") ? normalized.slice(1) : normalized,
  };
}
