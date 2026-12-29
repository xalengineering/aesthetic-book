import type { AppBindings } from "../env";
import { eraseClientData } from "../gdpr";

export interface RetentionCleanupSummary {
  expiredSessionsDeleted: number;
  oldSimConversationsDeleted: number;
  oldMessagesDeleted: number;
  expiredClientsErased: number;
  r2PhotosDeleted: number;
  expiredWaitlistLeadsDeleted: number;
}

/**
 * Automated GDPR Storage Limitation enforcement (Art. 5(1)(e)):
 * - Expired auth sessions
 * - AI simulator (`web_sim`) conversations older than 30 days
 * - Chat messages older than 365 days & orphaned old conversations
 * - Waitlist leads (`pending` / `archived`) older than 365 days
 * - Clients whose `retention_expires_at` has elapsed (max 50 per run)
 */
export async function runGdprRetentionCleanup(
  env: AppBindings,
  now = new Date()
): Promise<RetentionCleanupSummary> {
  const nowIso = now.toISOString();
  const nowSec = Math.floor(now.getTime() / 1000);
  const simCutoffIso = new Date(now.getTime() - 30 * 86400_000).toISOString();
  const msgCutoffIso = new Date(now.getTime() - 365 * 86400_000).toISOString();
  const waitlistCutoffSql = msgCutoffIso.slice(0, 19).replace("T", " ");

  const sessionRes = await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?")
    .bind(nowIso)
    .run();

  try {
    await env.DB.prepare("DELETE FROM rate_limits WHERE window_reset_at < ?")
      .bind(nowSec)
      .run();
    await env.DB.prepare("DELETE FROM security_audit_logs WHERE created_at < ?")
      .bind(msgCutoffIso)
      .run();
    await env.DB.prepare("DELETE FROM admin_session_revocations WHERE expires_at < ?")
      .bind(nowIso)
      .run();
    await env.DB.prepare("DELETE FROM webhook_dedup WHERE expires_at < ?")
      .bind(nowSec)
      .run();
  } catch {
    // Tollera ambienti test/locali in cui le migrazioni 0006/0007 non sono ancora applicate
  }

  let expiredWaitlistLeadsDeleted = 0;
  try {
    const waitlistRes = await env.DB.prepare(
      `DELETE FROM waitlist_leads
       WHERE status IN ('pending', 'archived')
         AND replace(substr(created_at, 1, 19), 'T', ' ') < ?`
    )
      .bind(waitlistCutoffSql)
      .run();
    expiredWaitlistLeadsDeleted = waitlistRes.meta?.changes ?? 0;
  } catch {
    // Tollera ambienti test senza tabella waitlist_leads
  }

  const simRes = await env.DB.prepare(
    "DELETE FROM conversations WHERE channel = 'web_sim' AND last_user_message_at < ?"
  )
    .bind(simCutoffIso)
    .run();

  const msgRes = await env.DB.prepare("DELETE FROM messages WHERE created_at < ?")
    .bind(msgCutoffIso)
    .run();

  await env.DB.prepare(
    `DELETE FROM conversations
     WHERE last_user_message_at < ?
       AND id NOT IN (SELECT DISTINCT conversation_id FROM messages)`
  )
    .bind(msgCutoffIso)
    .run();

  const { results: expiredClients } = await env.DB.prepare(
    `SELECT id, studio_id
     FROM clients
     WHERE retention_expires_at IS NOT NULL AND retention_expires_at < ?
     LIMIT 50`
  )
    .bind(nowIso)
    .all<{ id: string; studio_id: string }>();

  let expiredClientsErased = 0;
  let r2PhotosDeleted = 0;
  for (const row of expiredClients) {
    const res = await eraseClientData(env, row.studio_id, row.id);
    if (res.deletedClient) expiredClientsErased++;
    r2PhotosDeleted += res.deletedPhotos;
  }

  return {
    expiredSessionsDeleted: sessionRes.meta?.changes ?? 0,
    oldSimConversationsDeleted: simRes.meta?.changes ?? 0,
    oldMessagesDeleted: msgRes.meta?.changes ?? 0,
    expiredClientsErased,
    r2PhotosDeleted,
    expiredWaitlistLeadsDeleted,
  };
}
