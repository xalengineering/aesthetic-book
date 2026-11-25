import { describe, it, expect } from "vitest";
import { getAvailableSlots, localDateTimeToUtc } from "../src/server/scheduling/slots";
import { DEFAULT_OPENING_HOURS } from "../src/shared/types";

describe("Slot Engine (Europe/Rome)", () => {
  const fixedNow = new Date("2026-12-01T07:00:00.000Z"); // Martedì 08:00 CET

  it("genera slot liberi rispettando orari di apertura e durata servizio", () => {
    const slots = getAvailableSlots({
      dateStr: "2026-12-01", // Martedì (09:00 - 19:00)
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      now: fixedNow,
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0].label_local).toBe("09:00");
    expect(slots[slots.length - 1].label_local).toBe("18:00");
  });

  it("restituisce lista vuota nei giorni di chiusura (Domenica)", () => {
    const slots = getAvailableSlots({
      dateStr: "2026-12-06", // Domenica
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      now: fixedNow,
    });
    expect(slots).toEqual([]);
  });

  it("esclude sovrapposizioni e rispetta la pausa tra appuntamenti", () => {
    const bookedStart = localDateTimeToUtc("2026-12-01", "10:00").toISOString();
    const bookedEnd = localDateTimeToUtc("2026-12-01", "11:00").toISOString();

    const slots = getAvailableSlots({
      dateStr: "2026-12-01",
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [{ starts_at: bookedStart, ends_at: bookedEnd, status: "booked" }],
      now: fixedNow,
    });

    const labels = slots.map((s) => s.label_local);
    // 09:00 finirebbe alle 10:00 ma servono 15 min di pausa prima delle 10:00 -> escluso
    expect(labels).not.toContain("09:00");
    expect(labels).not.toContain("10:00");
    expect(labels).not.toContain("10:30");
    expect(labels).not.toContain("11:00"); // 11:00 viola pausa 15 min post-appuntamento
    expect(labels).toContain("11:30");
  });

  it("rilascia immediatamente lo slot se l'appuntamento è disdetto in anticipo", () => {
    const bookedStart = localDateTimeToUtc("2026-12-01", "10:00").toISOString();
    const bookedEnd = localDateTimeToUtc("2026-12-01", "11:00").toISOString();

    const slots = getAvailableSlots({
      dateStr: "2026-12-01",
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [
        { starts_at: bookedStart, ends_at: bookedEnd, status: "cancelled_early" },
      ],
      now: fixedNow,
    });

    expect(slots.map((s) => s.label_local)).toContain("10:00");
  });

  it("rispetta l'ultimo orario prenotabile (lastBookingTime) anche per trattamenti brevi", () => {
    const slots = getAvailableSlots({
      dateStr: "2026-12-01",
      openingHours: { "2": [["09:00", "20:00"]] },
      durationMinutes: 40, // Laminazione ciglia
      pauseMinutes: 60,
      lastBookingTime: "18:00",
      existingAppointments: [],
      now: fixedNow,
    });

    const labels = slots.map((s) => s.label_local);
    expect(labels).toContain("18:00");
    expect(labels).not.toContain("18:30");
    expect(labels).not.toContain("19:00");
  });
});
