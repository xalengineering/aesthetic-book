import { describe, it, expect } from "vitest";
import {
  getAvailableSlots,
  getDayClosureInfo,
  getItalianHolidayName,
  localDateTimeToUtc,
} from "../src/server/scheduling/slots";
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

  it("limita le prenotazioni all'orizzonte configurato (default 30 giorni)", () => {
    const day30 = getAvailableSlots({
      dateStr: "2026-12-31", // +30 giorni da 2026-12-01 (Giovedì)
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      maxAdvanceDays: 30,
      now: fixedNow,
    });
    expect(day30.length).toBeGreaterThan(0);

    const day31 = getAvailableSlots({
      dateStr: "2027-01-01", // +31 giorni (Venerdì) -> oltre 30 giorni
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      maxAdvanceDays: 30,
      now: fixedNow,
    });
    expect(day31).toEqual([]);

    const day34Extended = getAvailableSlots({
      dateStr: "2027-01-04", // +34 giorni (Lunedì) -> consentito con 45 giorni
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      maxAdvanceDays: 45,
      now: fixedNow,
    });
    expect(day34Extended.length).toBeGreaterThan(0);
  });

  it("blocca le festività italiane (es. 25 dicembre, Pasqua/Pasquetta) e distingue il motivo chiusura", () => {
    expect(getItalianHolidayName("2026-12-25")).toBe("Natale");
    expect(getItalianHolidayName("2026-04-05")).toBe("Pasqua");
    expect(getItalianHolidayName("2026-04-06")).toBe("Lunedì dell'Angelo (Pasquetta)");
    expect(getItalianHolidayName("2026-12-22")).toBeNull();

    const christmasSlots = getAvailableSlots({
      dateStr: "2026-12-25",
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      now: fixedNow,
    });
    expect(christmasSlots).toEqual([]);

    const christmasOpenIfDisabled = getAvailableSlots({
      dateStr: "2026-12-25",
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      closeItalianHolidays: false,
      now: fixedNow,
    });
    expect(christmasOpenIfDisabled.length).toBeGreaterThan(0);

    expect(
      getDayClosureInfo({
        dateStr: "2026-12-25",
        openingHours: DEFAULT_OPENING_HOURS,
        now: fixedNow,
      })
    ).toMatchObject({ closed: true, reason: "holiday" });

    expect(
      getDayClosureInfo({
        dateStr: "2026-12-06", // Domenica
        openingHours: DEFAULT_OPENING_HOURS,
        now: fixedNow,
      })
    ).toMatchObject({ closed: true, reason: "weekly_closed" });

    expect(
      getDayClosureInfo({
        dateStr: "2026-12-10",
        openingHours: DEFAULT_OPENING_HOURS,
        closedDates: ["2026-12-10"],
        now: fixedNow,
      })
    ).toMatchObject({ closed: true, reason: "custom_closed" });
  });

  it("applica preavviso minimo di 48 ore, mezze giornate chiuse e ferie multi-giorno", () => {
    // fixedNow = 2026-12-01 08:00 CET -> +48h = 2026-12-03 08:00 CET
    const tooSoon = getAvailableSlots({
      dateStr: "2026-12-02", // +24h -> tutto bloccato dal preavviso 48h
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      minAdvanceHours: 48,
      now: fixedNow,
    });
    expect(tooSoon).toEqual([]);

    const after48h = getAvailableSlots({
      dateStr: "2026-12-03", // +48h
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      minAdvanceHours: 48,
      now: fixedNow,
    });
    expect(after48h.length).toBeGreaterThan(0);

    // Chiusura mattina (09:00-13:00)
    const afternoonOnly = getAvailableSlots({
      dateStr: "2026-12-04",
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      closures: [{ start_date: "2026-12-04", end_date: "2026-12-04", period: "morning" }],
      now: fixedNow,
    });
    expect(afternoonOnly.every((s) => s.label_local >= "13:00")).toBe(true);
    expect(afternoonOnly.some((s) => s.label_local === "13:00")).toBe(true);

    // Chiusura pomeriggio (13:00-18:00)
    const morningOnly = getAvailableSlots({
      dateStr: "2026-12-04",
      openingHours: DEFAULT_OPENING_HOURS,
      durationMinutes: 60,
      pauseMinutes: 15,
      existingAppointments: [],
      closures: [{ start_date: "2026-12-04", end_date: "2026-12-04", period: "afternoon" }],
      now: fixedNow,
    });
    expect(morningOnly.every((s) => s.label_local <= "12:00")).toBe(true);
    expect(morningOnly.length).toBeGreaterThan(0);

    // Ferie multi-giorno 2026-12-10 -> 2026-12-15
    const holidays = [{ start_date: "2026-12-10", end_date: "2026-12-15", period: "full" as const }];
    expect(
      getAvailableSlots({
        dateStr: "2026-12-14",
        openingHours: DEFAULT_OPENING_HOURS,
        durationMinutes: 60,
        pauseMinutes: 15,
        existingAppointments: [],
        closures: holidays,
        now: fixedNow,
      })
    ).toEqual([]);
    expect(
      getAvailableSlots({
        dateStr: "2026-12-16",
        openingHours: DEFAULT_OPENING_HOURS,
        durationMinutes: 60,
        pauseMinutes: 15,
        existingAppointments: [],
        closures: holidays,
        now: fixedNow,
      }).length
    ).toBeGreaterThan(0);
  });
});
