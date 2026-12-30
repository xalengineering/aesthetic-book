import React, { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Calendar, Users, TrendingUp, Settings, MessageCircle } from "lucide-react";
import { apiFetch } from "./lib/api";
import type { ConversationRecord, Studio } from "../shared/types";
import LandingPage from "./pages/LandingPage";
import AuthPage from "./pages/AuthPage";
import CalendarPage from "./pages/CalendarPage";
import ClientsPage from "./pages/ClientsPage";
import FinancePage from "./pages/FinancePage";
import SettingsPage from "./pages/SettingsPage";
import InboxPage from "./pages/InboxPage";
import PublicBookingPage from "./pages/PublicBookingPage";
import ManageAppointmentPage from "./pages/ManageAppointmentPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import AdminPage from "./pages/AdminPage";
import { AppShell } from "./components/AppShell";
import { copyToClipboard } from "../shared/clipboard";

const SESSION_HINT_KEY = "ab_session_hint";
const INVITE_CODE_REGEX = /^[A-Z0-9_-]{3,40}$/i;

function hasSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function setSessionHint(active: boolean): void {
  try {
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, "1");
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. Safari private mode)
  }
}

export default function App() {
  const location = useLocation();
  const isAdminRoute =
    location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  const isStandalonePublicRoute =
    location.pathname.startsWith("/b/") ||
    location.pathname.startsWith("/m/") ||
    location.pathname === "/privacy" ||
    isAdminRoute;
  const isLandingRoute = location.pathname === "/";

  const [studio, setStudio] = useState<Studio | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(
    isStandalonePublicRoute || (isLandingRoute && !hasSessionHint())
  );
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const [escalationCount, setEscalationCount] = useState(0);

  useEffect(() => {
    if (isStandalonePublicRoute) {
      setAuthChecked(true);
      return;
    }

    // SEC-LP-05: Su "/" senza hint locale, evita chiamate a freddo verso /api/auth/me (zero 401/wake Worker)
    if (isLandingRoute && !hasSessionHint()) {
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    apiFetch<{ studio: Studio }>("/api/auth/me")
      .then((res) => {
        if (cancelled) return;
        setStudio(res.studio);
        setSessionHint(true);
      })
      .catch(() => {
        if (cancelled) return;
        setStudio(null);
        setSessionHint(false);
      })
      .finally(() => {
        if (!cancelled) setAuthChecked(true);
      });

    return () => {
      cancelled = true;
    };
  }, [isStandalonePublicRoute, isLandingRoute]);

  useEffect(() => {
    if (!studio || isStandalonePublicRoute || isLandingRoute) return;
    apiFetch<{ conversations: ConversationRecord[] }>("/api/inbox")
      .then((res) => {
        const count = res.conversations.filter(
          (c) => c.ai_paused === 1 && Boolean(c.escalation_reason)
        ).length;
        setEscalationCount(count);
      })
      .catch(() => {});
  }, [studio?.id, location.pathname, isStandalonePublicRoute, isLandingRoute]);

  function handleAuthenticated(nextStudio: Studio) {
    setSessionHint(true);
    setStudio(nextStudio);
    setAuthChecked(true);
  }

  function handleClearSession() {
    setSessionHint(false);
    setStudio(null);
    setAuthChecked(true);
  }

  if (isStandalonePublicRoute) {
    return (
      <Routes>
        <Route path="/b/:slug" element={<PublicBookingPage />} />
        <Route path="/m/:token" element={<ManageAppointmentPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/*" element={<AdminPage />} />
      </Routes>
    );
  }

  if (isLandingRoute) {
    const rawInvite = new URLSearchParams(location.search).get("invite")?.trim() || "";
    if (INVITE_CODE_REGEX.test(rawInvite)) {
      return <Navigate to={`/login?invite=${encodeURIComponent(rawInvite)}`} replace />;
    }
    return <LandingPage isAuthenticated={Boolean(studio)} />;
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
        Caricamento Aesthetic-Book...
      </div>
    );
  }

  if (location.pathname === "/login") {
    if (studio) {
      return <Navigate to="/calendar" replace />;
    }
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  if (!studio) {
    return <Navigate to="/login" replace />;
  }

  const bookingUrl = `${window.location.origin}/b/${studio.slug}`;

  async function handleCopyLink() {
    const ok = await copyToClipboard(bookingUrl);
    setCopyStatus(ok ? "copied" : "failed");
    if (ok) {
      setTimeout(() => setCopyStatus("idle"), 2500);
    }
  }

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    handleClearSession();
  }

  const navItems = [
    { to: "/calendar", label: "Agenda", icon: Calendar, badge: 0 },
    { to: "/inbox", label: "Inbox", icon: MessageCircle, badge: escalationCount },
    { to: "/clients", label: "Clienti", icon: Users, badge: 0 },
    { to: "/finance", label: "Entrate", icon: TrendingUp, badge: 0 },
    { to: "/settings", label: "Studio", icon: Settings, badge: 0 },
  ];

  return (
    <AppShell
      studioName={studio.name}
      bookingUrl={bookingUrl}
      navItems={navItems}
      linkCopyStatus={copyStatus}
      onDismissCopyFallback={() => setCopyStatus("idle")}
      onCopyLink={handleCopyLink}
      onLogout={handleLogout}
    >
      <Routes>
        <Route path="/calendar" element={<CalendarPage studio={studio} />} />
        <Route path="/inbox" element={<InboxPage studio={studio} onEscalationCountChange={setEscalationCount} />} />
        <Route path="/clients" element={<ClientsPage studio={studio} />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route
          path="/settings"
          element={
            <SettingsPage
              studio={studio}
              onStudioUpdated={setStudio}
              onAccountDeleted={handleClearSession}
            />
          }
        />
        <Route path="*" element={<Navigate to="/calendar" replace />} />
      </Routes>
    </AppShell>
  );
}
