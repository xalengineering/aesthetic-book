export interface AppBindings {
  DB: D1Database;
  PHOTOS?: R2Bucket;
  APP_BASE_URL?: string;
  CRON_SECRET?: string;
  WA_ACCESS_TOKEN?: string;
  WA_PHONE_NUMBER_ID?: string;
  WA_APP_SECRET?: string;
  WA_VERIFY_TOKEN?: string;
  WA_REMINDER_TEMPLATE_NAME?: string;
  WA_ALERT_TEMPLATE_NAME?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  AI_GATEWAY_BASE_URL?: string;
  IG_APP_SECRET?: string;
  IG_VERIFY_TOKEN?: string;
  IG_ACCESS_TOKEN?: string;
  REGISTRATION_MODE?: string;
  BETA_INVITE_CODE?: string;
  PLATFORM_ADMIN_SECRET?: string;
  MAX_MONTHLY_AI_TURNS?: string;
}

export interface AppVariables {
  userId: string;
  studioId: string;
}
