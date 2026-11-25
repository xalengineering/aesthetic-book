import {
  GoogleGenAI,
  createPartFromFunctionResponse,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";
import type { AppBindings } from "../env";
import type { ServiceItem, Studio } from "../../shared/types";
import { normalizePhoneE164, withStudioScope } from "../db/tenant";
import { evaluateSafetyGuardrail } from "./guardrail";
import { notifyStudioOwner } from "../notifications/webpush";
import {
  formatLocalDateItalian,
  formatLocalTime,
  getAvailableSlots,
  type AvailableSlot,
} from "../scheduling/slots";
import { currentPeriodYm } from "../cron/reminders";
import { isWithinInstagram24hWindow } from "../instagram/client";

export interface HandleIncomingMessageInput {
  env: AppBindings;
  studio: Studio;
  channel: "instagram" | "whatsapp" | "web_sim";
  externalUserId: string;
  messageText: string;
  externalMessageId?: string | null;
  senderDisplayName?: string | null;
  enforce24hWindow?: boolean;
}

export interface HandleIncomingMessageResult {
  conversationId: string;
  replied: boolean;
  replyText: string | null;
  escalated: boolean;
  escalationReason: string | null;
  aiPaused: boolean;
  duplicate?: boolean;
  usedFallback?: boolean;
  windowExpired?: boolean;
  bookingCreated?: {
    appointmentId: string;
    serviceName: string;
    startsAt: string;
  } | null;
}

interface ConversationRow {
  id: string;
  studio_id: string;
  client_id: string | null;
  channel: string;
  external_user_id: string;
  ai_paused: number;
  ai_paused_until: string | null;
  escalation_reason: string | null;
  last_user_message_at: string;
}

const FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "list_services",
    description:
      "Restituisce i trattamenti attivi dello studio con prezzi in euro, durata e se sono refill.",
    parametersJsonSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_available_slots",
    description:
      "Calcola gli orari reali disponibili dello studio per una data specifica (YYYY-MM-DD).",
    parametersJsonSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Data richiesta nel formato YYYY-MM-DD (es. 2026-12-02).",
        },
        service_name: {
          type: "string",
          description: "Nome del trattamento desiderato, se indicato dalla cliente.",
        },
      },
      required: ["date"],
    },
  },
  {
    name: "book_appointment",
    description:
      "Registra una nuova prenotazione reale in agenda solo dopo aver confermato servizio, orario ISO, nome completo e numero di telefono/WhatsApp della cliente.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        service_name: {
          type: "string",
          description: "Nome esatto o parziale del trattamento scelto dalla cliente.",
        },
        starts_at_iso: {
          type: "string",
          description: "Timestamp ISO completo dello slot scelto (es. quello restituito da get_available_slots).",
        },
        client_name: {
          type: "string",
          description: "Nome e cognome (o nome completo) della cliente.",
        },
        client_phone: {
          type: "string",
          description: "Numero di telefono / WhatsApp della cliente.",
        },
        notes: {
          type: "string",
          description: "Eventuali note brevi della cliente.",
        },
      },
      required: ["service_name", "starts_at_iso", "client_name", "client_phone"],
    },
  },
  {
    name: "escalate_to_human",
    description:
      "Mette in pausa l'assistente AI e invia subito una notifica urgente alla titolare dello studio.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        reason: {
          type: "string",
          description: "Motivo sintetico dell'escalation (es. 'Richiesta consulenza speciale' o 'Reclamo').",
        },
        client_reply: {
          type: "string",
          description: "Breve risposta neutra per avvisare la cliente che la titolare risponderà personalmente.",
        },
      },
      required: ["reason"],
    },
  },
];

function formatEuroFromCents(cents: number): string {
  const eur = (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2);
  return `€${eur.replace(".", ",")}`;
}

function getLocalYyyyMmDd(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

async function incrementAiUsage(db: D1Database, studioId: string): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO usage_ledger (id, studio_id, period_ym, wa_utility_sent, ai_turns_count)
         VALUES (?, ?, ?, 0, 1)
         ON CONFLICT(studio_id, period_ym)
         DO UPDATE SET ai_turns_count = ai_turns_count + 1`
      )
      .bind(crypto.randomUUID(), studioId, currentPeriodYm())
      .run();
  } catch {
    // Non bloccare la risposta in chat se il contatore usage fallisce
  }
}

async function findOrCreateConversation(params: {
  db: D1Database;
  studioId: string;
  channel: "instagram" | "whatsapp" | "web_sim";
  externalUserId: string;
  nowIso: string;
}): Promise<ConversationRow> {
  const existing = await params.db
    .prepare(
      `SELECT * FROM conversations
       WHERE studio_id = ? AND channel = ? AND external_user_id = ?
       LIMIT 1`
    )
    .bind(params.studioId, params.channel, params.externalUserId)
    .first<Record<string, unknown>>();

  if (existing) {
    await params.db
      .prepare("UPDATE conversations SET last_user_message_at = ? WHERE id = ?")
      .bind(params.nowIso, String(existing.id))
      .run();
    return {
      id: String(existing.id),
      studio_id: String(existing.studio_id),
      client_id: (existing.client_id as string) || null,
      channel: String(existing.channel),
      external_user_id: String(existing.external_user_id),
      ai_paused: Number(existing.ai_paused ?? 0),
      ai_paused_until: (existing.ai_paused_until as string) || null,
      escalation_reason: (existing.escalation_reason as string) || null,
      last_user_message_at: params.nowIso,
    };
  }

  const id = crypto.randomUUID();
  await params.db
    .prepare(
      `INSERT INTO conversations
       (id, studio_id, client_id, channel, external_user_id, ai_paused, last_user_message_at)
       VALUES (?, ?, NULL, ?, ?, 0, ?)`
    )
    .bind(id, params.studioId, params.channel, params.externalUserId, params.nowIso)
    .run();

  return {
    id,
    studio_id: params.studioId,
    client_id: null,
    channel: params.channel,
    external_user_id: params.externalUserId,
    ai_paused: 0,
    ai_paused_until: null,
    escalation_reason: null,
    last_user_message_at: params.nowIso,
  };
}

async function insertChatMessage(params: {
  db: D1Database;
  conversationId: string;
  sender: "client" | "ai" | "owner" | "system";
  body: string;
  externalMessageId?: string | null;
  flaggedCategory?: string | null;
}): Promise<void> {
  await params.db
    .prepare(
      `INSERT INTO messages (id, conversation_id, sender, body, external_message_id, flagged_category)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      params.conversationId,
      params.sender,
      params.body,
      params.externalMessageId ?? null,
      params.flaggedCategory ?? null
    )
    .run();
}

function matchServiceByName(services: ServiceItem[], query?: string): ServiceItem | null {
  if (services.length === 0) return null;
  if (!query) return services[0];
  const q = query.trim().toLowerCase();
  const exact = services.find((s) => s.name.toLowerCase() === q);
  if (exact) return exact;
  const partial = services.find(
    (s) => s.name.toLowerCase().includes(q) || q.includes(s.name.toLowerCase())
  );
  return partial ?? null;
}

async function fetchSlotsForDate(params: {
  db: D1Database;
  studio: Studio;
  dateStr: string;
  durationMinutes: number;
}) {
  const baseDate = new Date(`${params.dateStr}T12:00:00Z`);
  if (Number.isNaN(baseDate.getTime())) {
    return { validDate: false, slots: [] as AvailableSlot[] };
  }
  const fromIso = new Date(baseDate.getTime() - 36 * 60 * 60 * 1000).toISOString();
  const toIso = new Date(baseDate.getTime() + 48 * 60 * 60 * 1000).toISOString();

  const { results } = await params.db
    .prepare(
      `SELECT starts_at, ends_at, status FROM appointments
       WHERE studio_id = ? AND starts_at >= ? AND starts_at <= ? AND status != 'cancelled'`
    )
    .bind(params.studio.id, fromIso, toIso)
    .all<{ starts_at: string; ends_at: string; status: string }>();

  const slots = getAvailableSlots({
    dateStr: params.dateStr,
    openingHours: params.studio.opening_hours,
    durationMinutes: params.durationMinutes,
    pauseMinutes: params.studio.booking_rules.pause_minutes,
    existingAppointments: results,
    lastBookingTime: params.studio.booking_rules.last_booking_time ?? null,
    timeZone: params.studio.timezone,
  });

  return { validDate: true, slots };
}

function buildPublicBookingUrl(env: AppBindings, studio: Studio): string {
  const base = (env.APP_BASE_URL || "https://aesthetic-book.aesthetic-book.workers.dev").replace(
    /\/+$/,
    ""
  );
  return `${base}/b/${studio.slug}`;
}

function buildDeterministicFallbackReply(params: {
  studio: Studio;
  services: ServiceItem[];
  messageText: string;
  bookingUrl: string;
  nextAvailableDate: string;
  sampleSlots: Array<{ startsAt: string; label: string }>;
}): string {
  const { studio, services, messageText, bookingUrl, nextAvailableDate, sampleSlots } = params;
  const text = messageText.toLowerCase();
  const intro = `Ciao! Sono ${studio.assistant_name}, l'assistente digitale di ${studio.name}.`;

  if (/\b(prezz|cost|listino|quanto|trattament|laminaz|ciglia|refill|sopraccigl)\b/i.test(text)) {
    if (services.length === 0) {
      return `${intro} La titolare sta completando il listino trattamenti. Puoi verificare qui o prenotare su: ${bookingUrl}`;
    }
    const list = services
      .slice(0, 8)
      .map((s) => `• ${s.name}: ${formatEuroFromCents(s.price_cents)} (${s.duration_minutes} min)`)
      .join("\n");
    return `${intro} Ecco i nostri trattamenti attivi:\n${list}\n\nQuando preferiresti venire? Puoi anche scegliere giorno e ora in autonomia qui: ${bookingUrl}`;
  }

  if (/\b(post|libero|disponibil|prenot|appuntament|quando|orari|domani|oggi|settimana)\b/i.test(text)) {
    const slotText =
      sampleSlots.length > 0
        ? `Per ${formatLocalDateItalian(new Date(`${nextAvailableDate}T12:00:00Z`), studio.timezone)} abbiamo disponibilità ad esempio alle ${sampleSlots
            .slice(0, 4)
            .map((s) => s.label)
            .join(", ")}.`
        : "Puoi vedere tutti i prossimi giorni disponibili direttamente dal calendario online.";
    return `${intro} ${slotText} Prenota in 20 secondi qui: ${bookingUrl} (oppure scrivimi trattamento, giorno, nome e telefono).`;
  }

  return `${intro} Posso aiutarti con listino prezzi, disponibilità reali e prenotazioni per ${studio.name}. Per prenotare subito al volo puoi usare anche il link diretto: ${bookingUrl}`;
}

export async function handleIncomingStudioMessage(
  input: HandleIncomingMessageInput
): Promise<HandleIncomingMessageResult> {
  const {
    env,
    studio,
    channel,
    externalUserId,
    messageText,
    externalMessageId,
    senderDisplayName,
    enforce24hWindow = false,
  } = input;

  if (externalMessageId) {
    const dup = await env.DB.prepare(
      `SELECT m.conversation_id FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       WHERE c.studio_id = ? AND m.external_message_id = ?
       LIMIT 1`
    )
      .bind(studio.id, externalMessageId)
      .first<{ conversation_id: string }>();
    if (dup) {
      return {
        conversationId: dup.conversation_id,
        replied: false,
        replyText: null,
        escalated: false,
        escalationReason: null,
        aiPaused: false,
        duplicate: true,
      };
    }
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const conv = await findOrCreateConversation({
    db: env.DB,
    studioId: studio.id,
    channel,
    externalUserId,
    nowIso,
  });

  // 1. Pre-LLM Safety Guardrail (DEC-007) — mai aggirabile
  const guardrail = evaluateSafetyGuardrail(messageText, studio.name);

  await insertChatMessage({
    db: env.DB,
    conversationId: conv.id,
    sender: "client",
    body: messageText,
    externalMessageId: externalMessageId ?? null,
    flaggedCategory: guardrail.safe ? null : guardrail.reason,
  });

  if (!guardrail.safe) {
    const escalationReason = `${guardrail.reason}: ${guardrail.matchedRule}`;
    await env.DB.prepare(
      `UPDATE conversations
       SET ai_paused = 1, ai_paused_until = NULL, escalation_reason = ?
       WHERE id = ? AND studio_id = ?`
    )
      .bind(escalationReason, conv.id, studio.id)
      .run();

    await insertChatMessage({
      db: env.DB,
      conversationId: conv.id,
      sender: "system",
      body: guardrail.staticReply,
      flaggedCategory: guardrail.reason,
    });

    await notifyStudioOwner(env, studio.id, {
      title: `Attenzione richiesta in chat (${studio.name})`,
      body: `${senderDisplayName || externalUserId}: "${messageText.slice(0, 120)}"`,
      url: "/inbox",
      ownerWhatsapp: studio.owner_alert_whatsapp,
    });

    return {
      conversationId: conv.id,
      replied: true,
      replyText: guardrail.staticReply,
      escalated: true,
      escalationReason,
      aiPaused: true,
    };
  }

  // 2. Verifica pausa AI (escalation aperta o takeover manuale 2h)
  if (conv.ai_paused === 1) {
    const pausedUntilMs = conv.ai_paused_until ? Date.parse(conv.ai_paused_until) : NaN;
    if (!Number.isNaN(pausedUntilMs) && pausedUntilMs <= nowMs) {
      await env.DB.prepare(
        `UPDATE conversations
         SET ai_paused = 0, ai_paused_until = NULL, escalation_reason = NULL
         WHERE id = ? AND studio_id = ?`
      )
        .bind(conv.id, studio.id)
        .run();
    } else {
      return {
        conversationId: conv.id,
        replied: false,
        replyText: null,
        escalated: Boolean(conv.escalation_reason),
        escalationReason: conv.escalation_reason,
        aiPaused: true,
      };
    }
  }

  // 3. Controllo finestra 24h Meta Instagram
  if (enforce24hWindow && !isWithinInstagram24hWindow(conv.last_user_message_at, nowMs)) {
    return {
      conversationId: conv.id,
      replied: false,
      replyText: null,
      escalated: false,
      escalationReason: null,
      aiPaused: false,
      windowExpired: true,
    };
  }

  const scope = withStudioScope(env.DB, studio.id);
  const services = await scope.listServices(true);
  const bookingUrl = buildPublicBookingUrl(env, studio);

  let escalatedByModel = false;
  let modelEscalationReason: string | null = null;
  let escalationNeutralReply: string | null = null;
  let bookingCreated: HandleIncomingMessageResult["bookingCreated"] = null;
  let replyText = "";
  let usedFallback = false;

  if (!env.GEMINI_API_KEY) {
    usedFallback = true;
    const tomorrow = new Date(nowMs + 24 * 60 * 60 * 1000);
    const tomorrowStr = getLocalYyyyMmDd(tomorrow, studio.timezone);
    const defaultDuration = services[0]?.duration_minutes ?? 90;
    const { slots } = await fetchSlotsForDate({
      db: env.DB,
      studio,
      dateStr: tomorrowStr,
      durationMinutes: defaultDuration,
    });
    replyText = buildDeterministicFallbackReply({
      studio,
      services,
      messageText,
      bookingUrl,
      nextAvailableDate: tomorrowStr,
      sampleSlots: slots.map((s) => ({
        startsAt: s.starts_at,
        label: s.label_local,
      })),
    });
  } else {
    try {
      replyText = await runGeminiLoop({
        env,
        studio,
        channel,
        externalUserId,
        conversationId: conv.id,
        conversationClientId: conv.client_id,
        services,
        bookingUrl,
        nowIso,
        onBooked: (booking) => {
          bookingCreated = booking;
        },
        onEscalate: (reason, customReply) => {
          escalatedByModel = true;
          modelEscalationReason = reason;
          escalationNeutralReply = customReply;
        },
      });
    } catch (err) {
      console.error("[agent] Errore Gemini fallback attivato:", err);
      usedFallback = true;
      const tomorrowStr = getLocalYyyyMmDd(
        new Date(nowMs + 24 * 60 * 60 * 1000),
        studio.timezone
      );
      replyText = buildDeterministicFallbackReply({
        studio,
        services,
        messageText,
        bookingUrl,
        nextAvailableDate: tomorrowStr,
        sampleSlots: [],
      });
    }
  }

  if (escalatedByModel) {
    const finalReply =
      escalationNeutralReply ||
      `Grazie per averci scritto! Passo subito il tuo messaggio alla titolare di ${studio.name}, così potrà risponderti personalmente al più presto.`;
    await env.DB.prepare(
      `UPDATE conversations
       SET ai_paused = 1, ai_paused_until = NULL, escalation_reason = ?
       WHERE id = ? AND studio_id = ?`
    )
      .bind(modelEscalationReason || "Escalation AI", conv.id, studio.id)
      .run();

    await insertChatMessage({
      db: env.DB,
      conversationId: conv.id,
      sender: "system",
      body: finalReply,
      flaggedCategory: "model_escalation",
    });

    await notifyStudioOwner(env, studio.id, {
      title: `Richiesta attenzione in chat (${studio.name})`,
      body: `${senderDisplayName || externalUserId}: ${modelEscalationReason || messageText.slice(0, 100)}`,
      url: "/inbox",
      ownerWhatsapp: studio.owner_alert_whatsapp,
    });

    await incrementAiUsage(env.DB, studio.id);

    return {
      conversationId: conv.id,
      replied: true,
      replyText: finalReply,
      escalated: true,
      escalationReason: modelEscalationReason,
      aiPaused: true,
      usedFallback,
      bookingCreated,
    };
  }

  await insertChatMessage({
    db: env.DB,
    conversationId: conv.id,
    sender: "ai",
    body: replyText,
  });

  await incrementAiUsage(env.DB, studio.id);

  return {
    conversationId: conv.id,
    replied: true,
    replyText,
    escalated: false,
    escalationReason: null,
    aiPaused: false,
    usedFallback,
    bookingCreated,
  };
}

async function runGeminiLoop(params: {
  env: AppBindings;
  studio: Studio;
  channel: "instagram" | "whatsapp" | "web_sim";
  externalUserId: string;
  conversationId: string;
  conversationClientId: string | null;
  services: ServiceItem[];
  bookingUrl: string;
  nowIso: string;
  onBooked: (booking: { appointmentId: string; serviceName: string; startsAt: string }) => void;
  onEscalate: (reason: string, customReply: string | null) => void;
}): Promise<string> {
  const {
    env,
    studio,
    channel,
    externalUserId,
    conversationId,
    services,
    bookingUrl,
    nowIso,
  } = params;

  const { results: historyRows } = await env.DB.prepare(
    `SELECT sender, body FROM messages
     WHERE conversation_id = ?
     ORDER BY created_at DESC, rowid DESC
     LIMIT 12`
  )
    .bind(conversationId)
    .all<{ sender: string; body: string }>();

  const orderedHistory = [...historyRows].reverse();
  const contents: Content[] = orderedHistory.map((m) => ({
    role: m.sender === "client" ? "user" : "model",
    parts: [{ text: m.body }],
  }));

  const todayLocal = getLocalYyyyMmDd(new Date(nowIso), studio.timezone);
  const systemInstruction = `Sei ${studio.assistant_name}, l'assistente digitale AI dello studio "${studio.name}" (${studio.timezone}).
Data odierna locale: ${todayLocal} (${nowIso}).
Link prenotazione diretta self-service: ${bookingUrl}

Regole inderogabili:
1. Trasparenza EU AI Act: al primo messaggio presentati esplicitamente come assistente digitale (es. "Ciao! Sono ${studio.assistant_name}, l'assistente digitale di ${studio.name}"). Non fingere mai di essere la titolare umana.
2. Usa SEMPRE i tool per leggere prezzi reali (list_services), verificare disponibilità (get_available_slots) o registrare prenotazioni (book_appointment). Non inventare MAI prezzi, trattamenti o orari.
3. Per prenotare tramite book_appointment ti servono: trattamento scelto, data e orario esatto dallo slot restituito da get_available_slots, nome completo della cliente e numero di telefono/WhatsApp.
4. Puoi sempre ricordare alla cliente che può anche prenotare al volo dal link ${bookingUrl}.
5. Se la cliente segnala problemi fisici/medici, allergie gravi, reclami o vuole parlare con la titolare, chiama subito escalate_to_human e non dare pareri medici.
6. Rispondi in italiano naturale, caldo e conciso (massimo 3-5 frasi o breve elenco puntato).`;

  const ai = new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
    ...(env.AI_GATEWAY_BASE_URL ? { httpOptions: { baseUrl: env.AI_GATEWAY_BASE_URL } } : {}),
  });

  const modelName = env.GEMINI_MODEL || "gemini-2.5-flash";

  for (let step = 0; step < 5; step++) {
    const response = await ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction,
        temperature: 0.35,
        tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
      },
    });

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) {
      return (
        response.text?.trim() ||
        `Ciao! Sono ${studio.assistant_name}, l'assistente digitale di ${studio.name}. Come posso aiutarti? Puoi vedere gli orari disponibili anche qui: ${bookingUrl}`
      );
    }

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent);
    }

    const responseParts: Part[] = [];
    for (const fc of calls) {
      const fnName = fc.name ?? "unknown";
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const result = await executeToolCall({
        fnName,
        args,
        env,
        studio,
        channel,
        externalUserId,
        conversationId,
        services,
        bookingUrl,
        onBooked: params.onBooked,
        onEscalate: params.onEscalate,
      });
      responseParts.push(
        createPartFromFunctionResponse(fc.id ?? fnName, fnName, result)
      );
      if (fnName === "escalate_to_human") {
        return (
          (typeof args.client_reply === "string" && args.client_reply.trim()) ||
          `Passo subito la tua richiesta alla titolare di ${studio.name}.`
        );
      }
    }

    contents.push({ role: "user", parts: responseParts });
  }

  return `Perfetto! Per completare subito la scelta giorno e orario puoi usare anche il nostro calendario online: ${bookingUrl}`;
}

async function executeToolCall(params: {
  fnName: string;
  args: Record<string, unknown>;
  env: AppBindings;
  studio: Studio;
  channel: "instagram" | "whatsapp" | "web_sim";
  externalUserId: string;
  conversationId: string;
  services: ServiceItem[];
  bookingUrl: string;
  onBooked: (booking: { appointmentId: string; serviceName: string; startsAt: string }) => void;
  onEscalate: (reason: string, customReply: string | null) => void;
}): Promise<Record<string, unknown>> {
  const { fnName, args, env, studio, channel, externalUserId, conversationId, services } = params;

  if (fnName === "list_services") {
    return {
      studio_name: studio.name,
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        price_eur: formatEuroFromCents(s.price_cents),
        duration_minutes: s.duration_minutes,
        is_refill: s.is_refill,
        refill_weeks_recommended: s.refill_weeks_recommended,
      })),
    };
  }

  if (fnName === "get_available_slots") {
    const dateStr = String(args.date || "").trim();
    const matchedService = matchServiceByName(
      services,
      typeof args.service_name === "string" ? args.service_name : undefined
    );
    const durationMinutes = matchedService?.duration_minutes ?? 90;
    const { validDate, slots } = await fetchSlotsForDate({
      db: env.DB,
      studio,
      dateStr,
      durationMinutes,
    });
    if (!validDate) {
      return { error: "Formato data non valido. Usa YYYY-MM-DD." };
    }
    return {
      date: dateStr,
      date_label_it: formatLocalDateItalian(new Date(`${dateStr}T12:00:00Z`), studio.timezone),
      service: matchedService ? matchedService.name : null,
      duration_minutes: durationMinutes,
      slots: slots.map((s) => ({
        starts_at_iso: s.starts_at,
        local_time: s.label_local,
      })),
    };
  }

  if (fnName === "book_appointment") {
    const serviceNameQuery = String(args.service_name || "");
    const startsAtIso = String(args.starts_at_iso || "").trim();
    const clientName = String(args.client_name || "").trim();
    const phoneNorm = normalizePhoneE164(String(args.client_phone || ""));

    if (!clientName || !phoneNorm) {
      return {
        ok: false,
        error: "Servono nome completo e numero di telefono/WhatsApp validi per prenotare.",
      };
    }

    const service = matchServiceByName(services, serviceNameQuery);
    if (!service) {
      return { ok: false, error: `Trattamento "${serviceNameQuery}" non trovato nel listino.` };
    }

    const parsedStart = new Date(startsAtIso);
    if (Number.isNaN(parsedStart.getTime())) {
      return { ok: false, error: "Timestamp starts_at_iso non valido." };
    }

    const dateStr = getLocalYyyyMmDd(parsedStart, studio.timezone);
    const { slots } = await fetchSlotsForDate({
      db: env.DB,
      studio,
      dateStr,
      durationMinutes: service.duration_minutes,
    });
    const requestedLocalTime = formatLocalTime(parsedStart, studio.timezone);
    const matchedSlot = slots.find(
      (s) => s.starts_at === parsedStart.toISOString() || s.label_local === requestedLocalTime
    );
    if (!matchedSlot) {
      return {
        ok: false,
        error: "Lo slot richiesto non è più disponibile.",
        available_slots: slots.slice(0, 6).map((s) => ({
          starts_at_iso: s.starts_at,
          local_time: s.label_local,
        })),
      };
    }

    const igScopedId = channel === "instagram" ? externalUserId : null;
    let clientRow = await env.DB.prepare(
      `SELECT id FROM clients WHERE studio_id = ? AND phone_e164 = ? LIMIT 1`
    )
      .bind(studio.id, phoneNorm)
      .first<{ id: string }>();

    if (!clientRow && igScopedId) {
      clientRow = await env.DB.prepare(
        `SELECT id FROM clients WHERE studio_id = ? AND ig_scoped_user_id = ? LIMIT 1`
      )
        .bind(studio.id, igScopedId)
        .first<{ id: string }>();
    }

    const clientId = clientRow?.id ?? crypto.randomUUID();
    if (!clientRow) {
      await env.DB.prepare(
        `INSERT INTO clients (id, studio_id, full_name, phone_e164, ig_scoped_user_id)
         VALUES (?, ?, ?, ?, ?)`
      )
        .bind(clientId, studio.id, clientName, phoneNorm, igScopedId)
        .run();
    } else if (igScopedId) {
      await env.DB.prepare(
        `UPDATE clients SET ig_scoped_user_id = COALESCE(ig_scoped_user_id, ?) WHERE id = ? AND studio_id = ?`
      )
        .bind(igScopedId, clientId, studio.id)
        .run();
    }

    await env.DB.prepare(
      `UPDATE conversations SET client_id = ? WHERE id = ? AND studio_id = ?`
    )
      .bind(clientId, conversationId, studio.id)
      .run();

    const appointmentId = crypto.randomUUID();
    const manageToken = crypto.randomUUID().replace(/-/g, "");
    const noteText = typeof args.notes === "string" && args.notes.trim() ? args.notes.trim() : null;

    await env.DB.prepare(
      `INSERT INTO appointments
       (id, studio_id, client_id, service_id, starts_at, ends_at, price_cents, source, status, manage_token, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'booked', ?, ?)`
    )
      .bind(
        appointmentId,
        studio.id,
        clientId,
        service.id,
        matchedSlot.starts_at,
        matchedSlot.ends_at,
        service.price_cents,
        channel === "instagram" ? "instagram_ai" : "ai_sim",
        manageToken,
        noteText
      )
      .run();

    params.onBooked({
      appointmentId,
      serviceName: service.name,
      startsAt: matchedSlot.starts_at,
    });

    const manageUrl = `${params.bookingUrl.replace(/\/b\/[^/]+$/, "")}/m/${manageToken}`;
    return {
      ok: true,
      appointment_id: appointmentId,
      service_name: service.name,
      price_eur: formatEuroFromCents(service.price_cents),
      local_date: formatLocalDateItalian(new Date(`${dateStr}T12:00:00Z`), studio.timezone),
      local_time: matchedSlot.label_local,
      manage_url: manageUrl,
    };
  }

  if (fnName === "escalate_to_human") {
    const reason = String(args.reason || "Escalation AI");
    const customReply = typeof args.client_reply === "string" ? args.client_reply : null;
    params.onEscalate(reason, customReply);
    return { ok: true, escalated: true };
  }

  return { error: `Tool non riconosciuto: ${fnName}` };
}
