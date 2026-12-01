import type { AppBindings } from "../env";
import { validateWebPushEndpoint } from "../security";
import { sendOwnerAlertTemplate } from "../whatsapp/client";

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function createVapidJwt(
  audience: string,
  subject: string,
  publicKeyB64Url: string,
  privateKeyB64Url: string
): Promise<string> {
  const header = base64UrlEncode(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = base64UrlEncode(JSON.stringify({ aud: audience, exp, sub: subject }));
  const unsigned = `${header}.${payload}`;

  const pubBytes = base64UrlDecode(publicKeyB64Url);
  // Uncompressed P-256 public key (65 bytes: 0x04 || x(32) || y(32))
  const x = base64UrlEncode(pubBytes.slice(1, 33));
  const y = base64UrlEncode(pubBytes.slice(33, 65));

  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y, d: privateKeyB64Url },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );

  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(unsigned)
  );
  return `${unsigned}.${base64UrlEncode(new Uint8Array(sig))}`;
}

/**
 * Send a lightweight Web Push ping (without payload encryption overhead) to wake the SW.
 * When VAPID keys are not yet configured, operates safely as a dry-run.
 */
export async function sendWebPushToStudio(
  env: AppBindings,
  studioId: string,
  notification: { title: string; body: string; url?: string }
): Promise<{ sent: number; failed: number; dryRun?: boolean }> {
  const { results } = await env.DB.prepare(
    "SELECT id, endpoint FROM push_subscriptions WHERE studio_id = ?"
  )
    .bind(studioId)
    .all<{ id: string; endpoint: string }>();

  if (results.length === 0) return { sent: 0, failed: 0 };

  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
    console.log("[WebPush dry-run] studioId=%s subscriptions=%d", studioId, results.length);
    return { sent: results.length, failed: 0, dryRun: true };
  }

  let sent = 0;
  let failed = 0;
  const subject = env.VAPID_SUBJECT || "mailto:xalengineering@proton.me";

  for (const sub of results) {
    if (!validateWebPushEndpoint(sub.endpoint)) {
      failed++;
      continue;
    }
    try {
      const origin = new URL(sub.endpoint).origin;
      const jwt = await createVapidJwt(
        origin,
        subject,
        env.VAPID_PUBLIC_KEY,
        env.VAPID_PRIVATE_KEY
      );
      const res = await fetch(sub.endpoint, {
        method: "POST",
        headers: {
          TTL: "86400",
          Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`,
        },
      });
      if (res.status === 404 || res.status === 410) {
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(sub.id).run();
        failed++;
      } else if (res.ok) {
        sent++;
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }

  return { sent, failed };
}

/**
 * Dual-channel owner alert (DEC-010): Web Push PWA + WhatsApp alert template.
 */
export async function notifyStudioOwner(
  env: AppBindings,
  studioId: string,
  params: { title: string; body: string; url?: string; ownerWhatsapp?: string | null }
): Promise<void> {
  const tasks: Promise<unknown>[] = [
    sendWebPushToStudio(env, studioId, {
      title: params.title,
      body: params.body,
      url: params.url || "/calendar",
    }),
  ];

  if (params.ownerWhatsapp) {
    tasks.push(
      sendOwnerAlertTemplate(env, {
        ownerPhoneE164: params.ownerWhatsapp,
        title: params.title,
        details: params.body,
      })
    );
  }

  await Promise.allSettled(tasks);
}
