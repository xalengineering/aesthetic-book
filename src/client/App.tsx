import React, { useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import {
  Calendar,
  Users,
  TrendingUp,
  Settings,
  LogOut,
  Link2,
  Check,
  MessageCircle,
} from "lucide-react";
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
      <div className="min-h-screen flex items-center justify-center bg-stone-50 text-stone-500 text-sm">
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
    <div className="min-h-screen bg-stone-50 flex flex-col pb-20 sm:pb-0 overflow-x-clip">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-stone-200 px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-bold text-stone-900 truncate text-base">{studio.name}</h1>
            <p className="text-[11px] text-rose-700 font-medium">Aesthetic-Book · Pilota</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 transition"
              title="Copia link prenotazione per bio Instagram"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copied ? "Link copiato!" : "Link Bio IG"}</span>
            </button>
            <button
              onClick={handleLogout}
              className="p-2 rounded-full text-stone-400 hover:text-stone-700 hover:bg-stone-100"
              title="Esci"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Sub-Nav */}
      <nav className="hidden sm:block bg-white border-b border-stone-200">
        <div className="max-w-4xl mx-auto px-4 flex gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition ${
                    isActive
                      ? "border-rose-700 text-rose-800"
                      : "border-transparent text-stone-500 hover:text-stone-800"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {item.label}
                {item.badge > 0 && (
                  <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      {/* Content */}
      <main className="flex-1 max-w-4xl w-full min-w-0 mx-auto px-4 py-5">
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
      </main>

      {/* Mobile Bottom Nav (PWA App-Like) */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 pb-safe">
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative flex flex-col items-center justify-center py-2.5 gap-1 text-[11px] font-medium ${
                    isActive ? "text-rose-700" : "text-stone-500"
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                {item.badge > 0 && (
                  <span className="absolute top-1.5 right-3 h-2 w-2 rounded-full bg-red-600" />
                )}
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
