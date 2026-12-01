import type { AppBindings } from "../env";

export interface WhatsAppSendResult {
  ok: boolean;
  dryRun?: boolean;
  messageId?: string;
  error?: string;
}

const META_GRAPH_VERSION = "v21.0";

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Verify Meta webhook X-Hub-Signature-256 header using HMAC-SHA256 (Web Crypto API).
 * Fail-closed: rejects all requests when appSecret is missing or signature format is invalid.
 */
export async function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  appSecret: string | undefined
): Promise<boolean> {
  const secret = (appSecret || "").trim();
  if (!secret) return false;
  if (!signatureHeader || !/^sha256=[0-9a-f]{64}$/i.test(signatureHeader.trim())) {
    return false;
  }

  const expectedHex = signatureHeader.trim().slice("sha256=".length).toLowerCase();
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const actualHex = toHex(sig);

  if (actualHex.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actualHex.length; i++) {
    diff |= actualHex.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

async function postWhatsAppGraph(
  env: AppBindings,
  payload: Record<string, unknown>
): Promise<WhatsAppSendResult> {
  if (!env.WA_ACCESS_TOKEN || !env.WA_PHONE_NUMBER_ID) {
    console.log("[WhatsApp dry-run] Missing WA credentials, type:", payload.type);
    return { ok: true, dryRun: true, messageId: `dryrun_${crypto.randomUUID()}` };
  }

  const url = `https://graph.facebook.com/${META_GRAPH_VERSION}/${env.WA_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.WA_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as {
      error?: { code?: number; type?: string };
    };
    console.error(
      "[WhatsApp API error]",
      res.status,
      errJson.error?.type || "GraphError",
      errJson.error?.code ?? 0
    );
    return { ok: false, error: `WhatsApp Graph API HTTP ${res.status}` };
  }

  const data = (await res.json()) as { messages?: Array<{ id: string }> };
  return { ok: true, messageId: data.messages?.[0]?.id };
}

/**
 * Send UTILITY appointment reminder template with 3 Quick Reply buttons:
 * [Confermo ✅] [Devo spostare 📅] [Disdico ❌]
 * Variables: {{1}} clientName, {{2}} studioName, {{3}} serviceName, {{4}} dateLabel, {{5}} timeLabel
 */
export async function sendAppointmentReminderTemplate(
  env: AppBindings,
  params: {
    toPhoneE164: string;
    clientName: string;
    studioName: string;
    serviceName: string;
    dateLabel: string;
    timeLabel: string;
  }
): Promise<WhatsAppSendResult> {
  const templateName = env.WA_REMINDER_TEMPLATE_NAME || "promemoria_appuntamento_it";
  return postWhatsAppGraph(env, {
    messaging_product: "whatsapp",
    to: params.toPhoneE164.replace(/^\+/, ""),
    type: "template",
    template: {
      name: templateName,
      language: { code: "it" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: params.clientName },
            { type: "text", text: params.studioName },
            { type: "text", text: params.serviceName },
            { type: "text", text: params.dateLabel },
            { type: "text", text: params.timeLabel },
          ],
        },
      ],
    },
  });
}

/**
 * Send UTILITY alert template to studio owner (disdetta last-minute o escalation sanitaria/contestazione).
 */
export async function sendOwnerAlertTemplate(
  env: AppBindings,
  params: {
    ownerPhoneE164: string;
    title: string;
    details: string;
  }
): Promise<WhatsAppSendResult> {
  const templateName = env.WA_ALERT_TEMPLATE_NAME || "alert_titolare_escalation_it";
  return postWhatsAppGraph(env, {
    messaging_product: "whatsapp",
    to: params.ownerPhoneE164.replace(/^\+/, ""),
    type: "template",
    template: {
      name: templateName,
      language: { code: "it" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: params.title },
            { type: "text", text: params.details },
          ],
        },
      ],
    },
  });
}

/**
 * Send freeform text inside an open 24h customer service window (e.g. right after Quick Reply click).
 */
export async function sendFreeformWhatsAppText(
  env: AppBindings,
  toPhoneE164: string,
  body: string
): Promise<WhatsAppSendResult> {
  return postWhatsAppGraph(env, {
    messaging_product: "whatsapp",
    to: toPhoneE164.replace(/^\+/, ""),
    type: "text",
    text: { body, preview_url: true },
  });
}
