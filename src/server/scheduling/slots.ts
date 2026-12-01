import type { OpeningHours, StudioClosureEntry } from "../../shared/types";

export interface ExistingSlot {
  starts_at: string; // ISO UTC
  ends_at: string; // ISO UTC
  status: string;
}

export interface AvailableSlot {
  starts_at: string; // ISO UTC
  ends_at: string; // ISO UTC
  label_local: string; // es. "09:30"
}

const INACTIVE_STATUSES = new Set(["cancelled_early", "no_show", "rescheduled"]);

/**
 * Compute timezone offset in minutes (e.g. +60 for CET, +120 for CEST in Europe/Rome)
 * for a given local date/time using Intl.DateTimeFormat.
 */
export function getTimeZoneOffsetMinutes(dateUtc: Date, timeZone = "Europe/Rome"): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = dtf.formatToParts(dateUtc);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  const asUtcMs = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    map.hour,
    map.minute,
    map.second
  );
  return Math.round((asUtcMs - dateUtc.getTime()) / 60_000);
}

/**
 * Convert a local date string ("YYYY-MM-DD") and time ("HH:MM") in `timeZone`
 * into an exact UTC Date.
 */
export function localDateTimeToUtc(
  dateStr: string,
  hhmm: string,
  timeZone = "Europe/Rome"
): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const roughUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  const offset1 = getTimeZoneOffsetMinutes(roughUtc, timeZone);
  const adjusted = new Date(roughUtc.getTime() - offset1 * 60_000);
  const offset2 = getTimeZoneOffsetMinutes(adjusted, timeZone);
  if (offset2 !== offset1) {
    return new Date(roughUtc.getTime() - offset2 * 60_000);
  }
  return adjusted;
}

export function formatLocalTime(dateUtc: Date, timeZone = "Europe/Rome"): string {
  return new Intl.DateTimeFormat("it-IT", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(dateUtc);
}

export function formatLocalDateItalian(dateUtc: Date, timeZone = "Europe/Rome"): string {
  return new Intl.DateTimeFormat("it-IT", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(dateUtc);
}

export function getLocalDateStr(date: Date, timeZone = "Europe/Rome"): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function getMaxBookableDateStr(
  maxAdvanceDays: number,
  timeZone = "Europe/Rome",
  now = new Date()
): string {
  const todayStr = getLocalDateStr(now, timeZone);
  const [y, m, d] = todayStr.split("-").map(Number);
  const horizonUtc = new Date(Date.UTC(y, m - 1, d + Math.max(1, Math.floor(maxAdvanceDays)), 12, 0, 0));
  return horizonUtc.toISOString().slice(0, 10);
}

export function isWithinBookingHorizon(
  dateStr: string,
  maxAdvanceDays?: number | null,
  timeZone = "Europe/Rome",
  now = new Date()
): boolean {
  if (!maxAdvanceDays || maxAdvanceDays <= 0) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  return dateStr <= getMaxBookableDateStr(maxAdvanceDays, timeZone, now);
}

const ITALIAN_FIXED_HOLIDAYS: Record<string, string> = {
  "01-01": "Capodanno",
  "01-06": "Epifania",
  "04-25": "Festa della Liberazione",
  "05-01": "Festa dei Lavoratori",
  "06-02": "Festa della Repubblica",
  "08-15": "Ferragosto",
  "11-01": "Ognissanti",
  "12-08": "Immacolata Concezione",
  "12-25": "Natale",
  "12-26": "Santo Stefano",
};

function getEasterUtcDate(year: number): Date {
  // Algoritmo gregoriano di Meeus/Jones/Butcher
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

export function getItalianHolidayName(dateStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const mmdd = dateStr.slice(5);
  if (ITALIAN_FIXED_HOLIDAYS[mmdd]) {
    return ITALIAN_FIXED_HOLIDAYS[mmdd];
  }
  const year = Number(dateStr.slice(0, 4));
  const easter = getEasterUtcDate(year);
  if (easter.toISOString().slice(0, 10) === dateStr) {
    return "Pasqua";
  }
  const easterMonday = new Date(easter.getTime() + 86400_000);
  if (easterMonday.toISOString().slice(0, 10) === dateStr) {
    return "Lunedì dell'Angelo (Pasquetta)";
  }
  return null;
}

export type ClosureReason = "beyond_horizon" | "holiday" | "custom_closed" | "weekly_closed";

export interface DayClosureInfo {
  closed: boolean;
  reason: ClosureReason | null;
  label: string | null;
}

const WEEKDAY_SHORT_TO_KEY: Record<string, string> = {
  Sun: "0",
  Mon: "1",
  Tue: "2",
  Wed: "3",
  Thu: "4",
  Fri: "5",
  Sat: "6",
};

const WEEKDAY_KEY_TO_IT: Record<string, string> = {
  "0": "domenica",
  "1": "lunedì",
  "2": "martedì",
  "3": "mercoledì",
  "4": "giovedì",
  "5": "venerdì",
  "6": "sabato",
};

function getWeekdayKey(dateStr: string, timeZone = "Europe/Rome"): string {
  const noonUtc = localDateTimeToUtc(dateStr, "12:00", timeZone);
  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(noonUtc);
  return WEEKDAY_SHORT_TO_KEY[weekdayShort] ?? "1";
}

export function getDateClosures(
  dateStr: string,
  closures: StudioClosureEntry[] = [],
  closedDates: string[] = []
): {
  fullDay: boolean;
  fullLabel: string | null;
  blockedPeriods: Array<"morning" | "afternoon">;
} {
  const active = closures.filter((c) => c.start_date <= dateStr && dateStr <= c.end_date);
  const fullEntry = active.find((c) => c.period === "full");
  const hasMorning = active.some((c) => c.period === "morning");
  const hasAfternoon = active.some((c) => c.period === "afternoon");
  const fullDay = Boolean(fullEntry) || closedDates.includes(dateStr) || (hasMorning && hasAfternoon);
  if (fullDay) {
    return {
      fullDay: true,
      fullLabel: fullEntry?.label?.trim() || null,
      blockedPeriods: [],
    };
  }
  const blockedPeriods: Array<"morning" | "afternoon"> = [];
  if (hasMorning) blockedPeriods.push("morning");
  if (hasAfternoon) blockedPeriods.push("afternoon");
  return { fullDay: false, fullLabel: null, blockedPeriods };
}

export function getBlockedPeriodRangesMs(
  dateStr: string,
  closures: StudioClosureEntry[] = [],
  closedDates: string[] = [],
  timeZone = "Europe/Rome"
): Array<[number, number]> {
  const { blockedPeriods } = getDateClosures(dateStr, closures, closedDates);
  return blockedPeriods.map((period) =>
    period === "morning"
      ? [
          localDateTimeToUtc(dateStr, "09:00", timeZone).getTime(),
          localDateTimeToUtc(dateStr, "13:00", timeZone).getTime(),
        ]
      : [
          localDateTimeToUtc(dateStr, "13:00", timeZone).getTime(),
          localDateTimeToUtc(dateStr, "18:01", timeZone).getTime(),
        ]
  );
}

export function hasBlockedHalfDayOverlap(
  startMs: number,
  endMs: number,
  dateStr: string,
  closures: StudioClosureEntry[] = [],
  closedDates: string[] = [],
  timeZone = "Europe/Rome"
): boolean {
  const ranges = getBlockedPeriodRangesMs(dateStr, closures, closedDates, timeZone);
  return ranges.some(([bStart, bEnd]) => startMs < bEnd && endMs > bStart);
}

export function formatClosuresItalian(
  closures: StudioClosureEntry[] = [],
  closedDates: string[] = []
): string {
  const parts: string[] = [];
  for (const c of closures) {
    const range = c.start_date === c.end_date ? c.start_date : `dal ${c.start_date} al ${c.end_date}`;
    const periodLabel =
      c.period === "morning"
        ? "mattina (09:00–13:00)"
        : c.period === "afternoon"
          ? "pomeriggio (13:00–18:00)"
          : "giornata intera";
    parts.push(`${range} [${periodLabel}]${c.label ? ` (${c.label})` : ""}`);
  }
  for (const d of closedDates) {
    parts.push(`${d} [giornata intera]`);
  }
  return parts.join("; ");
}

export function getDayClosureInfo(params: {
  dateStr: string;
  openingHours: OpeningHours;
  closeItalianHolidays?: boolean;
  closedDates?: string[];
  closures?: StudioClosureEntry[];
  maxAdvanceDays?: number | null;
  timeZone?: string;
  now?: Date;
}): DayClosureInfo {
  const {
    dateStr,
    openingHours,
    closeItalianHolidays = true,
    closedDates = [],
    closures = [],
    maxAdvanceDays = 30,
    timeZone = "Europe/Rome",
    now = new Date(),
  } = params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { closed: true, reason: null, label: "Formato data non valido." };
  }

  if (
    maxAdvanceDays != null &&
    maxAdvanceDays > 0 &&
    !isWithinBookingHorizon(dateStr, maxAdvanceDays, timeZone, now)
  ) {
    return {
      closed: true,
      reason: "beyond_horizon",
      label: `Le prenotazioni sono aperte fino a ${maxAdvanceDays} giorni in anticipo.`,
    };
  }

  if (closeItalianHolidays) {
    const holiday = getItalianHolidayName(dateStr);
    if (holiday) {
      return {
        closed: true,
        reason: "holiday",
        label: `Lo studio è chiuso per festività (${holiday}).`,
      };
    }
  }

  const customClosure = getDateClosures(dateStr, closures, closedDates);
  if (customClosure.fullDay) {
    return {
      closed: true,
      reason: "custom_closed",
      label:
        customClosure.fullLabel ||
        "Lo studio è chiuso in questa giornata (ferie/chiusura straordinaria).",
    };
  }

  const dowKey = getWeekdayKey(dateStr, timeZone);
  const ranges = openingHours[dowKey] ?? [];
  if (ranges.length === 0) {
    return {
      closed: true,
      reason: "weekly_closed",
      label: `Lo studio è chiuso di ${WEEKDAY_KEY_TO_IT[dowKey] ?? "questa giornata"}.`,
    };
  }

  return { closed: false, reason: null, label: null };
}

export function formatOpeningHoursItalian(openingHours: OpeningHours): string {
  const order: Array<[string, string]> = [
    ["1", "Lunedì"],
    ["2", "Martedì"],
    ["3", "Mercoledì"],
    ["4", "Giovedì"],
    ["5", "Venerdì"],
    ["6", "Sabato"],
    ["0", "Domenica"],
  ];
  return order
    .map(([key, label]) => {
      const ranges = openingHours[key] ?? [];
      if (ranges.length === 0) return `${label}: Chiuso`;
      return `${label}: ${ranges.map(([a, b]) => `${a}–${b}`).join(", ")}`;
    })
    .join("; ");
}

/**
 * Generate available booking slots for a given local date ("YYYY-MM-DD").
 * Respects opening hours, holidays, custom closed dates, service duration, pause between appointments, and existing active bookings.
 */
export function getAvailableSlots(params: {
  dateStr: string;
  openingHours: OpeningHours;
  durationMinutes: number;
  pauseMinutes: number;
  existingAppointments: ExistingSlot[];
  lastBookingTime?: string | null;
  minAdvanceHours?: number;
  maxAdvanceDays?: number | null;
  closeItalianHolidays?: boolean;
  closedDates?: string[];
  closures?: StudioClosureEntry[];
  timeZone?: string;
  stepMinutes?: number;
  now?: Date;
}): AvailableSlot[] {
  const {
    dateStr,
    openingHours,
    durationMinutes,
    pauseMinutes,
    existingAppointments,
    lastBookingTime = null,
    minAdvanceHours = 0,
    maxAdvanceDays = 30,
    closeItalianHolidays = true,
    closedDates = [],
    closures = [],
    timeZone = "Europe/Rome",
    stepMinutes = 30,
    now = new Date(),
  } = params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || durationMinutes <= 0) {
    return [];
  }

  const closure = getDayClosureInfo({
    dateStr,
    openingHours,
    closeItalianHolidays,
    closedDates,
    closures,
    maxAdvanceDays,
    timeZone,
    now,
  });
  if (closure.closed) {
    return [];
  }

  const dowKey = getWeekdayKey(dateStr, timeZone);
  const ranges = openingHours[dowKey] ?? [];
  if (ranges.length === 0) return [];

  const activeBookings = existingAppointments
    .filter((a) => !INACTIVE_STATUSES.has(a.status))
    .map((a) => ({
      startMs: new Date(a.starts_at).getTime(),
      endMs: new Date(a.ends_at).getTime(),
    }));

  const blockedPeriodRanges = getBlockedPeriodRangesMs(dateStr, closures, closedDates, timeZone);

  const durationMs = durationMinutes * 60_000;
  const pauseMs = Math.max(0, pauseMinutes) * 60_000;
  const stepMs = stepMinutes * 60_000;
  const minStartMs =
    now.getTime() + Math.max(15 * 60_000, Math.max(0, minAdvanceHours) * 3600_000);
  const maxStartMs =
    lastBookingTime && /^\d{2}:\d{2}$/.test(lastBookingTime)
      ? localDateTimeToUtc(dateStr, lastBookingTime, timeZone).getTime()
      : null;

  const results: AvailableSlot[] = [];

  for (const [openHHMM, closeHHMM] of ranges) {
    const rangeStartMs = localDateTimeToUtc(dateStr, openHHMM, timeZone).getTime();
    const rangeEndMs = localDateTimeToUtc(dateStr, closeHHMM, timeZone).getTime();

    for (let cursor = rangeStartMs; cursor + durationMs <= rangeEndMs; cursor += stepMs) {
      if (cursor < minStartMs) continue;
      if (maxStartMs !== null && cursor > maxStartMs) continue;
      const candidateEnd = cursor + durationMs;

      const inBlockedPeriod = blockedPeriodRanges.some(
        ([bStart, bEnd]) => cursor < bEnd && candidateEnd > bStart
      );
      if (inBlockedPeriod) continue;

      // Overlap check including pause buffer before and after existing bookings
      const hasConflict = activeBookings.some((b) => {
        const blockedStart = b.startMs - pauseMs;
        const blockedEnd = b.endMs + pauseMs;
        return cursor < blockedEnd && candidateEnd > blockedStart;
      });

      if (!hasConflict) {
        const startDate = new Date(cursor);
        results.push({
          starts_at: startDate.toISOString(),
          ends_at: new Date(candidateEnd).toISOString(),
          label_local: formatLocalTime(startDate, timeZone),
        });
      }
    }
  }

  return results;
}
