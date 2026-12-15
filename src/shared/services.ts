import type { ServiceItem } from "./types";

export type ServiceBundleInput = Pick<
  ServiceItem,
  "id" | "name" | "duration_minutes" | "price_cents"
> & {
  addon_duration_minutes?: number | null;
};

export interface ServicesBundleResult {
  primaryServiceId: string | null;
  serviceIds: string[];
  totalDurationMinutes: number;
  totalPriceCents: number;
  displayName: string | null;
}

/**
 * Compute total duration, total price, primary service ID, and combined display name
 * for one or more treatments booked in a single appointment.
 *
 * When 2+ services are selected, the longest service uses its full `duration_minutes`,
 * while each additional service uses `addon_duration_minutes` (if configured) or falls back
 * to its standard `duration_minutes`.
 */
export function computeServicesBundle(
  selectedServices: ServiceBundleInput[]
): ServicesBundleResult {
  if (selectedServices.length === 0) {
    return {
      primaryServiceId: null,
      serviceIds: [],
      totalDurationMinutes: 60,
      totalPriceCents: 0,
      displayName: null,
    };
  }

  if (selectedServices.length === 1) {
    const s = selectedServices[0];
    return {
      primaryServiceId: s.id,
      serviceIds: [s.id],
      totalDurationMinutes: Math.max(1, Math.min(720, Math.round(s.duration_minutes))),
      totalPriceCents: Math.max(0, Math.round(s.price_cents)),
      displayName: s.name,
    };
  }

  let primaryIndex = 0;
  for (let i = 1; i < selectedServices.length; i++) {
    if (selectedServices[i].duration_minutes > selectedServices[primaryIndex].duration_minutes) {
      primaryIndex = i;
    }
  }

  let totalDuration = 0;
  let totalPrice = 0;
  for (let i = 0; i < selectedServices.length; i++) {
    const s = selectedServices[i];
    totalPrice += Math.max(0, Math.round(s.price_cents));
    if (i === primaryIndex) {
      totalDuration += s.duration_minutes;
    } else {
      const addon =
        s.addon_duration_minutes != null && s.addon_duration_minutes > 0
          ? s.addon_duration_minutes
          : s.duration_minutes;
      totalDuration += addon;
    }
  }

  return {
    primaryServiceId: selectedServices[primaryIndex].id,
    serviceIds: selectedServices.map((s) => s.id),
    totalDurationMinutes: Math.max(1, Math.min(720, Math.round(totalDuration))),
    totalPriceCents: totalPrice,
    displayName: selectedServices.map((s) => s.name).join(" + "),
  };
}

export function formatDurationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const hours = Math.floor(m / 60);
  const rem = m % 60;
  if (hours === 0) return `${rem} min`;
  if (rem === 0) return `${hours}h`;
  return `${hours}h ${String(rem).padStart(2, "0")}`;
}
