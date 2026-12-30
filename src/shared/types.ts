export type StudioCategory = "lash" | "nail" | "aesthetics";

export const PRIVACY_POLICY_VERSION = "2.0";
export const PRIVACY_POLICY_UPDATED_AT = "2026-11-26";

export type ConsentPurpose =
  | "booking_privacy_ack"
  | "wa_reminders"
  | "health_data_art9"
  | "technical_photos"
  | "account_privacy_ack"
  | "processing_restriction";

export interface ConsentRecord {
  id: string;
  studio_id: string;
  subject_type: "client" | "studio_user";
  subject_id: string;
  purpose: ConsentPurpose;
  granted: boolean;
  policy_version: string;
  mechanism: string;
  created_at: string;
}

export type AppointmentStatus =
  | "booked"
  | "reminder_sent"
  | "confirmed"
  | "rescheduled"
  | "cancelled_early"
  | "no_show"
  | "completed";

export type AppointmentSource = "manual" | "ig_ai" | "web_link";

/** Map day-of-week ("0" = Domenica ... "6" = Sabato) to list of [startHHMM, endHHMM] */
export type OpeningHours = Record<string, [string, string][]>;

export interface StudioClosureEntry {
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  period: "full" | "morning" | "afternoon";
  label?: string;
}

export interface BookingRules {
  pause_minutes: number;
  last_booking_time?: string | null; // es. "18:00" — ultimo orario di inizio prenotabile
  min_advance_hours?: number; // default 48 — ore minime di preavviso per prenotare
  max_advance_days?: number; // default 30 — prenotabile fino a N giorni in anticipo
  close_italian_holidays?: boolean; // default true — chiude nei giorni festivi italiani
  closed_dates?: string[]; // date extra di chiusura/ferie formato YYYY-MM-DD
  closures?: StudioClosureEntry[]; // chiusure multi-giorno e mezze giornate
  cancel_notice_hours?: number; // default 24 — ore minime di preavviso per disdetta online
  max_no_shows_before_block?: number; // default 3 — blocco prenotazioni dopo N buche (0 = off)
  require_deposit: boolean;
  deposit_amount_eur: number;
  differentiate_refill_pricing: boolean;
  ask_external_work_removal: boolean;
  reminder_hours_before: number;
}

export interface Studio {
  id: string;
  owner_user_id: string;
  name: string;
  slug: string;
  category: StudioCategory;
  assistant_name: string;
  timezone: string;
  opening_hours: OpeningHours;
  booking_rules: BookingRules;
  owner_alert_whatsapp: string | null;
  ig_account_id?: string | null;
  address?: string | null;
  address_notes?: string | null;
  plan_tier: "pilot" | "solo_1590" | "studio_2990";
  monthly_wa_reminder_cap: number;
  created_at: string;
}

export interface ConversationRecord {
  id: string;
  studio_id: string;
  client_id: string | null;
  channel: "instagram" | "whatsapp" | "web_sim";
  external_user_id: string;
  ai_paused: number;
  ai_paused_until: string | null;
  escalation_reason: string | null;
  last_user_message_at: string | null;
  created_at?: string;
  client_name?: string | null;
  last_message_body?: string | null;
  last_message_sender?: "client" | "ai" | "owner" | "system" | null;
  last_message_at?: string | null;
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  sender: "client" | "ai" | "owner" | "system";
  body: string;
  external_message_id: string | null;
  flagged_category: string | null;
  created_at: string;
}

export interface ServiceItem {
  id: string;
  studio_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  duration_minutes: number;
  addon_duration_minutes?: number | null;
  is_refill: boolean;
  refill_weeks_recommended: number | null;
  active: boolean;
  sort_order: number;
}

export interface TechnicalProfile {
  // Lash preset
  curl?: string; // es. C, CC, D, L
  lengths?: string; // es. 8-10-12mm
  thickness?: string; // es. 0.07
  glue?: string;
  eye_map?: string; // es. Cat Eye, Doll Eye
  // Nail / Aesthetics preset
  nail_shape?: string;
  nail_length?: string;
  gel_brand?: string;
  cuticle_notes?: string;
  skin_type?: string;
  treatment_protocol?: string;
  products_used?: string;
  skin_reactivity?: string;
  custom_notes?: string;
}

export interface ClientPhoto {
  id: string;
  client_id: string;
  label: string;
  mime_type: string;
  url: string;
  created_at: string;
}

export interface ClientRecord {
  id: string;
  studio_id: string;
  full_name: string;
  phone_e164: string | null;
  ig_username: string | null;
  notes: string | null;
  allergies: string | null;
  technical_profile: TechnicalProfile;
  gdpr_health_consent_at: string | null;
  photo_consent_at: string | null;
  wa_reminder_consent_at?: string | null;
  wa_reminder_opt_out?: boolean;
  processing_restricted?: boolean;
  retention_expires_at?: string | null;
  has_allergies?: boolean;
  no_show_count: number;
  booking_blocked?: boolean;
  created_at: string;
  last_appointment_at?: string | null;
  recommended_refill_date?: string | null;
}

export interface AppointmentRecord {
  id: string;
  studio_id: string;
  client_id: string;
  client_name?: string;
  client_phone?: string | null;
  client_has_allergies?: boolean;
  service_id: string | null;
  service_ids?: string[];
  service_name?: string | null;
  starts_at: string;
  ends_at: string;
  price_cents: number;
  source: AppointmentSource;
  status: AppointmentStatus;
  reminder_sent_at: string | null;
  confirmed_at: string | null;
  manage_token: string;
  notes: string | null;
  created_at: string;
}

export interface FinanceEntry {
  id: string;
  studio_id: string;
  entry_type: "income" | "expense";
  amount_cents: number;
  category: string;
  appointment_id: string | null;
  occurred_on: string;
  note: string | null;
}

export interface PilotDashboardMetrics {
  period_ym: string;
  income_cents: number;
  expense_cents: number;
  net_cents: number;
  total_appointments: number;
  confirmed_count: number;
  completed_count: number;
  cancelled_early_count: number;
  no_show_count: number;
  no_show_rate_pct: number;
  baseline_no_show_rate_pct: number;
  estimated_saved_cents: number;
  wa_utility_sent: number;
  monthly_wa_reminder_cap: number;
}

export const DEFAULT_OPENING_HOURS: OpeningHours = {
  "1": [["09:00", "19:00"]],
  "2": [["09:00", "19:00"]],
  "3": [["09:00", "19:00"]],
  "4": [["09:00", "19:00"]],
  "5": [["09:00", "19:00"]],
  "6": [["09:00", "13:00"]],
  "0": [],
};

export const DEFAULT_BOOKING_RULES: BookingRules = {
  pause_minutes: 15,
  last_booking_time: null,
  min_advance_hours: 48,
  max_advance_days: 30,
  close_italian_holidays: true,
  closed_dates: [],
  closures: [],
  cancel_notice_hours: 24,
  max_no_shows_before_block: 3,
  require_deposit: false,
  deposit_amount_eur: 0,
  differentiate_refill_pricing: false,
  ask_external_work_removal: true,
  reminder_hours_before: 24,
};
