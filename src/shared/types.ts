export type StudioCategory = "lash" | "nail" | "aesthetics";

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

export interface BookingRules {
  pause_minutes: number;
  last_booking_time?: string | null; // es. "18:00" — ultimo orario di inizio prenotabile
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
  gel_brand?: string;
  skin_type?: string;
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
  no_show_count: number;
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
  service_id: string | null;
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
  require_deposit: false,
  deposit_amount_eur: 0,
  differentiate_refill_pricing: false,
  ask_external_work_removal: true,
  reminder_hours_before: 24,
};
