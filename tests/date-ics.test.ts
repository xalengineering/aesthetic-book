import { describe, expect, it } from "vitest";
import { buildAppointmentIcs, getUpcomingOpenDates, toLocalDateInput } from "../src/shared/date";

describe("shared/date helpers", () => {
  it("converts UTC timestamp after Italian midnight to Europe/Rome local date", () => {
    // 2026-07-15 22:30:00Z = 2026-07-16 00:30:00 CEST (Europe/Rome)
    const lateUtc = new Date("2026-07-15T22:30:00.000Z");
    expect(toLocalDateInput(lateUtc, "Europe/Rome")).toBe("2026-07-16");
  });

  it("generates a valid RFC 5545 .ics calendar payload", () => {
    const ics = buildAppointmentIcs({
      id: "tok-123",
      title: "Refill Volume",
      studioName: "Lash Studio Sassuolo",
      startsAt: "2026-07-20T13:30:00.000Z",
      endsAt: "2026-07-20T15:00:00.000Z",
      manageUrl: "https://aesthetic-book.com/m/tok-123",
    });

    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("UID:tok-123@aesthetic-book.com\r\n");
    expect(ics).toContain("SUMMARY:Refill Volume — Lash Studio Sassuolo\r\n");
    expect(ics).toContain("DTSTART:20260720T133000Z\r\n");
    expect(ics).toContain("DTEND:20260720T150000Z\r\n");
    expect(ics).toContain("URL:https://aesthetic-book.com/m/tok-123\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
  });

  it("skips closed weekdays, closedDates, and full-day closure ranges in getUpcomingOpenDates", () => {
    // 2026-12-30 is Wednesday (3). minAdvanceHours=24 => starts at 2026-12-31 (Thu 4).
    const dates = getUpcomingOpenDates({
      now: new Date("2026-12-30T12:00:00.000Z"),
      minAdvanceHours: 24,
      maxAdvanceDays: 14,
      count: 4,
      openingHours: {
        "0": [], // Sun closed
        "1": [], // Mon closed
        "2": [["09:00", "18:00"]],
        "3": [["09:00", "18:00"]],
        "4": [["09:00", "18:00"]],
        "5": [["09:00", "18:00"]],
        "6": [["09:00", "14:00"]],
      },
      closedDates: ["2027-01-01"],
      closures: [{ start_date: "2027-01-02", end_date: "2027-01-03", period: "full", label: "Ferie" }],
    });

    // 2026-12-31 (Thu, open), 2027-01-01 (closedDates), 01-02..01-03 (closure), 01-04 (Mon closed) -> 01-05 (Tue), 01-06 (Wed), 01-07 (Thu)
    expect(dates).toEqual(["2026-12-31", "2027-01-05", "2027-01-06", "2027-01-07"]);
  });
});
