import React, { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Calendar, Users, TrendingUp, Settings, MessageCircle } from "lucide-react";
import { apiFetch } from "./lib/api";
import type { ConversationRecord, Studio } from "../shared/types";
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

export default function App() {
  const location = useLocation();
  const isAdminRoute =
    location.pathname === "/admin" || location.pathname.startsWith("/admin/");
  const isPublicRoute =
    location.pathname.startsWith("/b/") ||
    location.pathname.startsWith("/m/") ||
    location.pathname === "/privacy" ||
    isAdminRoute;

  const [studio, setStudio] = useState<Studio | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(!isPublicRoute);
  const [copied, setCopied] = useState(false);
  const [escalationCount, setEscalationCount] = useState(0);

  useEffect(() => {
    if (isPublicRoute) {
      setCheckingAuth(false);
      return;
    }
    apiFetch<{ studio: Studio }>("/api/auth/me")
      .then((res) => setStudio(res.studio))
      .catch(() => setStudio(null))
      .finally(() => setCheckingAuth(false));
  }, [isPublicRoute]);

  useEffect(() => {
    if (!studio || isPublicRoute) return;
    apiFetch<{ conversations: ConversationRecord[] }>("/api/inbox")
      .then((res) => {
        const count = res.conversations.filter(
          (c) => c.ai_paused === 1 && Boolean(c.escalation_reason)
        ).length;
        setEscalationCount(count);
      })
      .catch(() => {});
  }, [studio?.id, location.pathname, isPublicRoute]);

  if (isPublicRoute) {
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

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-muted">
        Caricamento Aesthetic-Book...
      </div>
    );
  }

  if (!studio) {
    return <AuthPage onAuthenticated={setStudio} />;
  }

  const bookingUrl = `${window.location.origin}/b/${studio.slug}`;

  function handleCopyLink() {
    navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleLogout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    setStudio(null);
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
      navItems={navItems}
      linkCopied={copied}
      onCopyLink={handleCopyLink}
      onLogout={handleLogout}
    >
      <Routes>
        <Route path="/calendar" element={<CalendarPage studio={studio} />} />
        <Route path="/inbox" element={<InboxPage studio={studio} />} />
        <Route path="/clients" element={<ClientsPage studio={studio} />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route
          path="/settings"
          element={
            <SettingsPage
              studio={studio}
              onStudioUpdated={setStudio}
              onAccountDeleted={() => setStudio(null)}
            />
          }
        />
        <Route path="*" element={<Navigate to="/calendar" replace />} />
      </Routes>
    </AppShell>
  );
}
