const INSTAGRAM_24H_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Meta Instagram Messaging API consentirà risposte gratuite SOLO entro 24 ore
 * dall'ultimo messaggio inviato dall'utente (DEC-003).
 */
export function isWithinInstagram24hWindow(
  lastUserMessageAtIso: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!lastUserMessageAtIso) return false;
  const lastMs = Date.parse(lastUserMessageAtIso);
  if (Number.isNaN(lastMs)) return false;
  const elapsed = nowMs - lastMs;
  return elapsed >= 0 && elapsed < INSTAGRAM_24H_WINDOW_MS;
}

export async function sendInstagramDm(params: {
  accessToken?: string;
  igAccountId?: string | null;
  recipientId: string;
  text: string;
}): Promise<{ ok: boolean; dryRun?: boolean; messageId?: string; error?: string }> {
  const { accessToken, igAccountId, recipientId, text } = params;
  if (!accessToken || !igAccountId) {
    return { ok: true, dryRun: true };
  }

  const endpoint = `https://graph.instagram.com/v21.0/${encodeURIComponent(igAccountId)}/messages`;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        recipient: { id: recipientId },
        messaging_type: "RESPONSE",
        message: { text },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      message_id?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error?.message || `Instagram API HTTP ${res.status}`,
      };
    }
    return { ok: true, messageId: data.message_id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Errore rete Instagram API",
    };
  }
}
