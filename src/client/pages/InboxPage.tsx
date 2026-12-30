import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import type { ConversationRecord, MessageRecord, Studio } from "../../shared/types";
import { Button, Card, ConfirmDialog, EmptyState, Modal, PageHeader } from "../components/ui";

interface Props {
  studio: Studio;
  onEscalationCountChange?: (count: number) => void;
}

interface SimMessage {
  id: string;
  sender: "client" | "ai" | "system";
  body: string;
  escalated?: boolean;
  usedFallback?: boolean;
  bookingCreated?: { appointmentId: string; serviceName: string; startsAt: string } | null;
}

const QUICK_PROMPTS = [
  "Ciao! Quanto costa la laminazione ciglia e i trattamenti?",
  "Avete posto libero domani per un appuntamento?",
  "Aiuto, mi bruciano gli occhi e sono tutti rossi",
];

function channelLabel(channel: string): string {
  if (channel === "instagram") return "Instagram DM";
  if (channel === "whatsapp") return "WhatsApp";
  return "Simulatore";
}

export default function InboxPage({ studio, onEscalationCountChange }: Props) {
  const [showSimulatorModal, setShowSimulatorModal] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "thread">("list");

  // Inbox state
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedConv, setSelectedConv] = useState<ConversationRecord | null>(null);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [within24h, setWithin24h] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResumeAi, setConfirmResumeAi] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmClearSim, setConfirmClearSim] = useState(false);
  const [clearingSim, setClearingSim] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const simEndRef = useRef<HTMLDivElement>(null);

  // Simulator state
  const [simUserId, setSimUserId] = useState(() => `sim-${Date.now()}`);
  const [simMessages, setSimMessages] = useState<SimMessage[]>([]);
  const [simInput, setSimInput] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  async function loadConversations(keepSelected = true) {
    setLoadingInbox(true);
    setInboxError(null);
    try {
      const res = await apiFetch<{ conversations: ConversationRecord[] }>("/api/inbox");
      setConversations(res.conversations);
      const nextEscCount = res.conversations.filter(
        (c) => c.ai_paused === 1 && Boolean(c.escalation_reason)
      ).length;
      onEscalationCountChange?.(nextEscCount);

      if (keepSelected && selectedId) {
        const stillExists = res.conversations.some((c) => c.id === selectedId);
        if (stillExists) {
          await loadThread(selectedId, false);
          return;
        }
      }
      if (res.conversations.length > 0) {
        await loadThread(res.conversations[0].id, false);
      } else {
        setSelectedId(null);
        setSelectedConv(null);
        setMessages([]);
      }
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore caricamento inbox");
    } finally {
      setLoadingInbox(false);
    }
  }

  async function loadThread(convId: string, switchMobile = true) {
    setSelectedId(convId);
    if (switchMobile) setMobileView("thread");
    setConfirmDeleteId(null);
    setLoadingThread(true);
    try {
      const res = await apiFetch<{
        conversation: ConversationRecord;
        messages: MessageRecord[];
        within24h: boolean;
      }>(`/api/inbox/${convId}`);
      setSelectedConv(res.conversation);
      setMessages(res.messages);
      setWithin24h(res.within24h);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore caricamento chat");
    } finally {
      setLoadingThread(false);
    }
  }

  useEffect(() => {
    loadConversations(false);
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, selectedId]);

  useEffect(() => {
    simEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [simMessages]);

  async function executeToggleAi() {
    if (!selectedConv) return;
    setInboxError(null);
    try {
      const nextPaused = selectedConv.ai_paused !== 1;
      await apiFetch(`/api/inbox/${selectedConv.id}/toggle-ai`, {
        method: "POST",
        body: JSON.stringify({ paused: nextPaused }),
      });
      setConfirmResumeAi(false);
      await loadConversations(true);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Impossibile cambiare stato AI.");
    }
  }

  function handleToggleAiClick() {
    if (!selectedConv) return;
    if (selectedConv.ai_paused === 1 && Boolean(selectedConv.escalation_reason)) {
      setConfirmResumeAi(true);
      return;
    }
    executeToggleAi();
  }

  async function handleDeleteConversation(convId: string) {
    setDeletingId(convId);
    setInboxError(null);
    try {
      await apiFetch(`/api/inbox/${convId}`, { method: "DELETE" });
      setConfirmDeleteId(null);
      await loadConversations(false);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore eliminazione chat");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleClearSimulator() {
    setClearingSim(true);
    setInboxError(null);
    try {
      await apiFetch("/api/inbox/simulator", { method: "DELETE" });
      setConfirmClearSim(false);
      await loadConversations(true);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Errore pulizia chat di prova");
    } finally {
      setClearingSim(false);
    }
  }

  async function handleSendManualReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedConv || !replyText.trim()) return;
    setSendingReply(true);
    setInboxError(null);
    try {
      await apiFetch(`/api/inbox/${selectedConv.id}/reply`, {
        method: "POST",
        body: JSON.stringify({ text: replyText.trim() }),
      });
      setReplyText("");
      await loadConversations(true);
    } catch (err) {
      setInboxError(err instanceof Error ? err.message : "Invio risposta fallito");
    } finally {
      setSendingReply(false);
    }
  }

  async function sendSimulatedMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || simLoading) return;
    setSimError(null);
    setSimLoading(true);
    const localId = `c-${Date.now()}`;
    setSimMessages((prev) => [...prev, { id: localId, sender: "client", body: trimmed }]);
    setSimInput("");

    try {
      const res = await apiFetch<{
        conversationId: string;
        replied: boolean;
        replyText: string | null;
        escalated: boolean;
        escalationReason: string | null;
        aiPaused: boolean;
        usedFallback?: boolean;
        bookingCreated?: { appointmentId: string; serviceName: string; startsAt: string } | null;
      }>("/api/inbox/simulate", {
        method: "POST",
        body: JSON.stringify({
          externalUserId: simUserId,
          message: trimmed,
        }),
      });

      if (res.replyText) {
        setSimMessages((prev) => [
          ...prev,
          {
            id: `r-${Date.now()}`,
            sender: res.escalated ? "system" : "ai",
            body: res.replyText!,
            escalated: res.escalated,
            usedFallback: res.usedFallback,
            bookingCreated: res.bookingCreated,
          },
        ]);
      } else if (res.aiPaused) {
        setSimMessages((prev) => [
          ...prev,
          {
            id: `p-${Date.now()}`,
            sender: "system",
            body: "AI in pausa su questa conversazione (escalation attiva o takeover manuale).",
            escalated: true,
          },
        ]);
      }
      loadConversations(false).catch(() => {});
    } catch (err) {
      setSimMessages((prev) => prev.filter((m) => m.id !== localId));
      setSimInput(trimmed);
      setSimError(err instanceof Error ? err.message : "Errore simulazione");
    } finally {
      setSimLoading(false);
    }
  }

  function resetSimulation() {
    setSimUserId(`sim-${Date.now()}`);
    setSimMessages([]);
    setSimError(null);
  }

  const escalationCount = conversations.filter(
    (c) => c.ai_paused === 1 && Boolean(c.escalation_reason)
  ).length;

  return (
    <div className="space-y-4 min-w-0 max-w-full">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          eyebrow={escalationCount > 0 ? `${escalationCount} escalation attive` : studio.name}
          title={`Inbox & Assistente ${studio.assistant_name}`}
          description={`Gestisci chat Instagram, WhatsApp ed escalation prioritarie.`}
        />

        <Button
          variant="secondary"
          onClick={() => setShowSimulatorModal(true)}
          className="text-xs"
        >
          <Sparkles className="h-4 w-4" />
          Prova {studio.assistant_name} (Simulatore)
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 min-w-0">
        {/* Lista conversazioni */}
        <Card
          className={`md:col-span-5 min-w-0 overflow-hidden p-3 sm:p-4 space-y-2 ${
            mobileView === "thread" ? "hidden md:block" : "block"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Conversazioni ({conversations.length})
            </h2>
            <div className="flex items-center gap-2">
              {conversations.some((c) => c.channel === "web_sim") &&
                (confirmClearSim ? (
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      variant="danger-solid"
                      disabled={clearingSim}
                      onClick={handleClearSimulator}
                      className="px-2.5 py-1 text-xs"
                    >
                      {clearingSim ? "..." : "Conferma"}
                    </Button>
                    <Button
                      variant="neutral"
                      onClick={() => setConfirmClearSim(false)}
                      className="px-2.5 py-1 text-xs"
                    >
                      Annulla
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearSim(true)}
                    className="min-h-11 min-w-11 inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-danger"
                    title="Elimina tutte le chat di prova del simulatore"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Pulisci test
                  </button>
                ))}
              <button
                type="button"
                onClick={() => loadConversations(true)}
                className="min-h-11 min-w-11 text-xs font-medium text-primary hover:underline"
              >
                Aggiorna
              </button>
            </div>
          </div>

          {loadingInbox && conversations.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">Caricamento chat...</p>
          ) : conversations.length === 0 ? (
            <EmptyState
              icon={MessageCircle}
              title="Nessuna chat ancora"
              description={`Quando arrivano messaggi Instagram o WhatsApp li trovi qui. Puoi anche provare ${studio.assistant_name} dal simulatore.`}
              action={
                <Button variant="secondary" onClick={() => setShowSimulatorModal(true)}>
                  Prova {studio.assistant_name}
                </Button>
              }
            />
          ) : (
            <div className="space-y-1.5 md:max-h-[500px] md:overflow-y-auto">
              {conversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                const isEscalated = conv.ai_paused === 1 && Boolean(conv.escalation_reason);
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => loadThread(conv.id, true)}
                    className={`min-h-11 min-w-11 w-full min-w-0 overflow-hidden rounded-button border p-2.5 text-left transition ${
                      isSelected ? "border-nude bg-blush" : "border-line hover:bg-neutral-bg"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {conv.client_name || "Contatto"}
                      </span>
                      <span className="shrink-0 rounded-full bg-neutral-bg px-2 py-0.5 text-[10px] font-medium text-muted">
                        {channelLabel(conv.channel)}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted">
                      {conv.last_message_body || "Nessun messaggio"}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {isEscalated ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2 py-0.5 text-[10px] font-semibold text-danger">
                          <AlertTriangle className="h-3 w-3" />
                          Richiede attenzione
                        </span>
                      ) : conv.ai_paused === 1 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-[10px] font-semibold text-warning">
                          <PauseCircle className="h-3 w-3" />
                          AI in pausa
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-[10px] font-semibold text-success">
                          <Bot className="h-3 w-3" />
                          {studio.assistant_name} attiva
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Dettaglio thread */}
        <Card
          className={`md:col-span-7 min-w-0 overflow-hidden flex-col min-h-[420px] ${
            mobileView === "list" ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="mb-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileView("list")}
              className="min-h-11 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" />
              Torna alle chat
            </button>
          </div>

          {inboxError && (
            <p role="alert" className="mb-3 rounded-card bg-danger-bg px-3 py-2 text-xs text-danger">
              {inboxError}
            </p>
          )}

          {loadingThread ? (
            <div className="flex flex-1 items-center justify-center text-xs text-muted py-12">
              Caricamento messaggi della conversazione...
            </div>
          ) : !selectedConv ? (
            <div className="flex flex-1 items-center justify-center text-xs text-muted">
              Seleziona una conversazione per leggere i messaggi e gestire {studio.assistant_name}.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-bold text-ink">
                    {selectedConv.client_name || "Contatto"}
                  </h3>
                  <p
                    className="truncate text-xs text-muted"
                    title={selectedConv.external_user_id}
                  >
                    {channelLabel(selectedConv.channel)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={selectedConv.ai_paused === 1 ? "success" : "warning"}
                    disabled={loadingThread}
                    onClick={handleToggleAiClick}
                    className="text-xs"
                  >
                    {selectedConv.ai_paused === 1 ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" />
                        Riprendi AI
                      </>
                    ) : (
                      <>
                        <PauseCircle className="h-3.5 w-3.5" />
                        Metti in pausa AI
                      </>
                    )}
                  </Button>
                  {confirmDeleteId === selectedConv.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        variant="danger-solid"
                        disabled={deletingId === selectedConv.id}
                        onClick={() => handleDeleteConversation(selectedConv.id)}
                        className="text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === selectedConv.id ? "Elimino..." : "Conferma elimina"}
                      </Button>
                      <Button
                        variant="neutral"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-xs"
                      >
                        Annulla
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="danger"
                      disabled={loadingThread}
                      onClick={() => setConfirmDeleteId(selectedConv.id)}
                      className="text-xs"
                      title="Elimina questa conversazione"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Elimina
                    </Button>
                  )}
                </div>
              </div>

              {selectedConv.escalation_reason && (
                <div className="mt-3 flex items-start gap-2 rounded-card border border-danger/30 bg-danger-bg px-3 py-2 text-xs text-danger">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="min-w-0 break-words [overflow-wrap:anywhere]">
                    <strong>Escalation attiva:</strong> {selectedConv.escalation_reason}
                  </div>
                </div>
              )}

              <div className="my-3 flex-1 max-h-[340px] overflow-y-auto space-y-2.5 rounded-card bg-neutral-bg p-3">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      m.sender === "client" ? "items-start" : "items-end"
                    }`}
                  >
                    <span className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-muted">
                      {m.sender === "client" && <User className="h-3 w-3" />}
                      {m.sender === "ai" && <Bot className="h-3 w-3 text-primary" />}
                      {m.sender === "client"
                        ? "Cliente"
                        : m.sender === "ai"
                          ? `${studio.assistant_name} (AI)`
                          : m.sender === "owner"
                            ? "Tu (Titolare)"
                            : "Sistema"}
                    </span>
                    <div
                      className={`max-w-[85%] whitespace-pre-line break-words [overflow-wrap:anywhere] rounded-card px-3.5 py-2 text-sm ${
                        m.sender === "client"
                          ? "border border-line bg-card text-ink"
                          : m.sender === "owner"
                            ? "bg-primary text-white"
                            : m.sender === "system"
                              ? "border border-danger/30 bg-danger-bg text-danger"
                              : "border border-nude bg-blush text-ink"
                      }`}
                    >
                      {m.body}
                    </div>
                  </div>
                ))}
                <div ref={threadEndRef} />
              </div>

              {selectedConv.channel === "web_sim" ? (
                <p className="rounded-card bg-canvas border border-line px-3 py-2 text-xs text-muted">
                  Conversazione di prova del simulatore: non ha un destinatario esterno a cui rispondere manualmente.
                </p>
              ) : (
                <>
                  {selectedConv.channel === "instagram" && !within24h && (
                    <p className="mb-2 rounded-card bg-warning-bg px-3 py-2 text-xs text-warning">
                      Finestra 24h Meta Instagram scaduta: non è consentito inviare nuovi DM finché la cliente non scrive di nuovo.
                    </p>
                  )}

                  <form onSubmit={handleSendManualReply} className="flex gap-2">
                    <input
                      aria-label="Rispondi manualmente"
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={loadingThread || (selectedConv.channel === "instagram" && !within24h)}
                      placeholder="Rispondi manualmente (mette in pausa l'AI per 2 ore)..."
                      className="min-w-0 flex-1 rounded-input border border-field px-3 py-2 text-sm focus:border-primary focus:outline-none disabled:bg-neutral-bg min-h-[46px]"
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={
                        loadingThread ||
                        sendingReply ||
                        !replyText.trim() ||
                        (selectedConv.channel === "instagram" && !within24h)
                      }
                      className="shrink-0 text-sm"
                    >
                      <Send className="h-4 w-4" />
                      Invia
                    </Button>
                  </form>
                </>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Modale Simulatore */}
      <Modal
        open={showSimulatorModal}
        onClose={() => setShowSimulatorModal(false)}
        title={`Prova ${studio.assistant_name} (Simulatore DM)`}
        description={`Usa il tuo vero listino (${studio.name}) e gli orari configurati in Studio.`}
        maxWidthClass="sm:max-w-2xl"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={simLoading}
                  onClick={() => sendSimulatedMessage(prompt)}
                  className="min-h-11 rounded-full border border-nude bg-blush px-3 py-1.5 text-xs font-medium text-primary hover:bg-nude/60 transition disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <Button variant="neutral" onClick={resetSimulation} className="text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Ricomincia
            </Button>
          </div>

          <div className="min-h-[240px] max-h-[360px] overflow-y-auto rounded-card bg-neutral-bg p-3 space-y-3">
            {simMessages.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center text-center text-muted">
                <Bot className="h-8 w-8 mb-2 text-nude" />
                <p className="text-sm font-medium text-muted">
                  Scrivi come una cliente su Instagram per testare {studio.assistant_name}
                </p>
                <p className="text-xs mt-1">
                  Puoi usare anche i bottoni rapidi qui sopra (incluso il test guardrail medico).
                </p>
              </div>
            ) : (
              simMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "client" ? "items-end" : "items-start"
                  }`}
                >
                  <span className="mb-1 text-[10px] font-medium text-muted">
                    {msg.sender === "client"
                      ? "Cliente (tu)"
                      : msg.sender === "system"
                        ? "Guardrail / Escalation"
                        : `${studio.assistant_name} (Assistente AI)`}
                  </span>
                  <div
                    className={`max-w-[85%] whitespace-pre-line break-words [overflow-wrap:anywhere] rounded-card px-3.5 py-2.5 text-sm ${
                      msg.sender === "client"
                        ? "bg-primary text-white"
                        : msg.sender === "system"
                          ? "border border-danger/30 bg-danger-bg text-danger"
                          : "border border-nude bg-card text-ink shadow-card"
                    }`}
                  >
                    {msg.body}
                  </div>
                  {msg.escalated && (
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-danger">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      AI messa in pausa automaticamente & titolare avvisata
                    </span>
                  )}
                  {msg.bookingCreated && (
                    <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success">
                      Appuntamento creato in Agenda: {msg.bookingCreated.serviceName}
                    </span>
                  )}
                  {msg.usedFallback && (
                    <span className="mt-0.5 text-[10px] text-muted">
                      Risposta generata in modalità listino locale (senza chiave Gemini attiva)
                    </span>
                  )}
                </div>
              ))
            )}
            <div ref={simEndRef} />
          </div>

          {simError && (
            <p role="alert" className="rounded-card bg-danger-bg px-3 py-2 text-xs text-danger">
              {simError}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendSimulatedMessage(simInput);
            }}
            className="flex gap-2"
          >
            <input
              aria-label={`Scrivi un DM a ${studio.assistant_name}`}
              type="text"
              value={simInput}
              onChange={(e) => setSimInput(e.target.value)}
              placeholder={`Scrivi un DM a ${studio.assistant_name}...`}
              className="min-w-0 flex-1 rounded-input border border-field px-3.5 py-2 text-sm focus:border-primary focus:outline-none min-h-[46px]"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={simLoading || !simInput.trim()}
              className="shrink-0 text-sm"
            >
              <Send className="h-4 w-4" />
              {simLoading ? "..." : "Invia"}
            </Button>
          </form>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmResumeAi}
        tone="warning"
        title="Riattivare l'assistente AI?"
        message={`Questa chat era stata fermata per escalation (${selectedConv?.escalation_reason || "verifica manuale"}). Confermi di aver già gestito la richiesta prima di riattivare ${studio.assistant_name}?`}
        confirmLabel="Sì, riattiva AI"
        onCancel={() => setConfirmResumeAi(false)}
        onConfirm={executeToggleAi}
      />
    </div>
  );
}
