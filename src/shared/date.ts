import type { OpeningHours, StudioClosureEntry } from "./types";

/**
 * Format a Date into YYYY-MM-DD in the given IANA timezone (default Europe/Rome)
 * so midnight-to-02:00 Italian bookings never shift back one day due to UTC.
 */
export function toLocalDateInput(date: Date, timeZone = "Europe/Rome"): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(date);
}

/**
 * Return the next `count` open YYYY-MM-DD dates in `timeZone`, respecting studio
 * opening hours, `closedDates`, and full-day `closures`.
 */
export function getUpcomingOpenDates(params: {
  openingHours?: OpeningHours | null;
  closures?: StudioClosureEntry[] | null;
  closedDates?: string[] | null;
  minAdvanceHours?: number;
  maxAdvanceDays?: number;
  count?: number;
  timeZone?: string;
  now?: Date;
}): string[] {
  const {
    openingHours,
    closures,
    closedDates,
    minAdvanceHours = 48,
    maxAdvanceDays = 30,
    count = 7,
    timeZone = "Europe/Rome",
    now = new Date(),
  } = params;

  const startOffsetDays = Math.max(0, Math.floor(minAdvanceHours / 24));
  const endOffsetDays = Math.max(startOffsetDays, maxAdvanceDays);
  const closedSet = new Set(closedDates ?? []);
  const results: string[] = [];

  // Anchor at midday UTC of today's local date so +N day steps never hit DST edge shifts
  const todayLocal = toLocalDateInput(now, timeZone);
  const [y, m, d] = todayLocal.split("-").map(Number);
  const anchorUtc = Date.UTC(y, m - 1, d, 12, 0, 0);

  for (let offset = startOffsetDays; offset <= endOffsetDays && results.length < count; offset++) {
    const candidate = new Date(anchorUtc + offset * 86_400_000);
    const dateStr = candidate.toISOString().slice(0, 10);
    const dayKey = String(candidate.getUTCDay()); // "0" = Sun ... "6" = Sat

    if (openingHours) {
      const ranges = openingHours[dayKey];
      if (!Array.isArray(ranges) || ranges.length === 0) continue;
    }
    if (closedSet.has(dateStr)) continue;
    if (
      closures?.some(
        (c) =>
          (!c.period || c.period === "full") &&
          dateStr >= c.start_date &&
          dateStr <= (c.end_date || c.start_date)
      )
    ) {
      continue;
    }
    results.push(dateStr);
  }

  return results;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function toIcsUtcStamp(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/**
 * Build an RFC 5545 .ics calendar invite for client-side download after public booking.
 */
export function buildAppointmentIcs(params: {
  id: string;
  title: string;
  studioName: string;
  startsAt: string;
  endsAt: string;
  manageUrl: string;
  location?: string | null;
}): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Aesthetic-Book//Booking//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(params.id)}@aesthetic-book.com`,
    `DTSTAMP:${toIcsUtcStamp(new Date())}`,
    `DTSTART:${toIcsUtcStamp(params.startsAt)}`,
    `DTEND:${toIcsUtcStamp(params.endsAt)}`,
    `SUMMARY:${escapeIcsText(`${params.title} — ${params.studioName}`)}`,
    `DESCRIPTION:${escapeIcsText(`Gestisci o sposta l'appuntamento: ${params.manageUrl}`)}`,
    ...(params.location ? [`LOCATION:${escapeIcsText(params.location)}`] : []),
    `URL:${params.manageUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.join("\r\n")}\r\n`;
}
