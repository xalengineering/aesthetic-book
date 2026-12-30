export type StatusTagTone = "primary" | "success" | "danger" | "warning" | "info" | "neutral";

export interface AppointmentStatusMeta {
  label: string;
  tone: StatusTagTone;
}

export const APPOINTMENT_STATUS_META: Record<string, AppointmentStatusMeta> = {
  booked: { label: "Prenotato", tone: "neutral" },
  reminder_sent: { label: "In attesa conferma", tone: "warning" },
  confirmed: { label: "Confermato", tone: "success" },
  cancelled_early: { label: "Disdetto", tone: "warning" },
  completed: { label: "Completato", tone: "info" },
  no_show: { label: "Buca", tone: "danger" },
  rescheduled: { label: "Spostato", tone: "neutral" },
};

export function getAppointmentStatusLabel(status: string): string {
  return APPOINTMENT_STATUS_META[status]?.label ?? status;
}

export function getAppointmentStatusTone(status: string): StatusTagTone {
  return APPOINTMENT_STATUS_META[status]?.tone ?? "neutral";
}

export const CONSENT_PURPOSE_LABELS: Record<string, string> = {
  gdpr_health_art9: "Consenso allergie e salute (Art. 9)",
  health_art9: "Consenso allergie e salute (Art. 9)",
  photo_consent: "Archivio foto prima/dopo",
  photo: "Archivio foto prima/dopo",
  wa_reminder: "Promemoria WhatsApp 24h",
  whatsapp_reminder: "Promemoria WhatsApp 24h",
  privacy_policy: "Informativa Privacy",
  booking_privacy: "Informativa prenotazione",
  marketing: "Comunicazioni promozionali",
};

export function getConsentPurposeLabel(purpose: string): string {
  return CONSENT_PURPOSE_LABELS[purpose] ?? purpose.replace(/_/g, " ");
}
