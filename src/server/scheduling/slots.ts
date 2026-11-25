import type { OpeningHours } from "../../shared/types";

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

/**
 * Generate available booking slots for a given local date ("YYYY-MM-DD").
 * Respects opening hours, service duration, pause between appointments, and existing active bookings.
 */
export function getAvailableSlots(params: {
  dateStr: string;
  openingHours: OpeningHours;
  durationMinutes: number;
  pauseMinutes: number;
  existingAppointments: ExistingSlot[];
  lastBookingTime?: string | null;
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
    timeZone = "Europe/Rome",
    stepMinutes = 30,
    now = new Date(),
  } = params;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || durationMinutes <= 0) {
    return [];
  }

  // Day of week in target timezone using noon local time to avoid midnight boundary issues
  const noonUtc = localDateTimeToUtc(dateStr, "12:00", timeZone);
  const weekdayShort = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  }).format(noonUtc);
  const weekdayMap: Record<string, string> = {
    Sun: "0",
    Mon: "1",
    Tue: "2",
    Wed: "3",
    Thu: "4",
    Fri: "5",
    Sat: "6",
  };
  const dowKey = weekdayMap[weekdayShort];
  const ranges = openingHours[dowKey] ?? [];
  if (ranges.length === 0) return [];

  const activeBookings = existingAppointments
    .filter((a) => !INACTIVE_STATUSES.has(a.status))
    .map((a) => ({
      startMs: new Date(a.starts_at).getTime(),
      endMs: new Date(a.ends_at).getTime(),
    }));

  const durationMs = durationMinutes * 60_000;
  const pauseMs = Math.max(0, pauseMinutes) * 60_000;
  const stepMs = stepMinutes * 60_000;
  const minStartMs = now.getTime() + 15 * 60_000; // almeno 15 min di preavviso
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
