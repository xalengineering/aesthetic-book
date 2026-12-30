import { useState } from "react";
import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { Check, Link2, LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button, ConfirmDialog, cx } from "./ui";

export interface ShellNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Numero di elementi da gestire (0 = nessun badge). */
  badge: number;
}

interface AppShellProps {
  studioName: string;
  bookingUrl?: string;
  navItems: ShellNavItem[];
  linkCopyStatus: "idle" | "copied" | "failed";
  onDismissCopyFallback?: () => void;
  onCopyLink: () => void;
  onLogout: () => void;
  children: ReactNode;
}

/**
 * Guscio dell'app: header bianco, sidebar (≥701px) e bottom-nav (≤700px).
 * Breakpoint 701px allineato ai mockup "Soft Beauty".
 */
export function AppShell({
  studioName,
  bookingUrl,
  navItems,
  linkCopyStatus,
  onDismissCopyFallback,
  onCopyLink,
  onLogout,
  children,
}: AppShellProps) {
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-canvas text-ink">
      <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-3 border-b border-line bg-card px-4 py-3 min-[701px]:px-6 min-[701px]:py-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/brand/logo-mark.webp"
            alt=""
            width={44}
            height={44}
            className="size-9 shrink-0 rounded-button object-contain min-[701px]:size-11"
          />
          <div className="min-w-0">
            <p className="truncate font-display text-xl font-semibold leading-tight text-primary-strong min-[701px]:text-[23px]">
              Aesthetic-Book
            </p>
            <p className="hidden truncate text-[11px] text-muted min-[400px]:block">
              Gestionale Studio
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className="hidden max-w-48 truncate text-sm font-medium text-muted lg:block"
            title={studioName}
          >
            {studioName}
          </span>
          <Button
            variant="secondary"
            onClick={onCopyLink}
            title="Copia link prenotazione per bio Instagram"
            className="px-2.5 text-xs min-[701px]:px-4 min-[701px]:text-[15px]"
          >
            {linkCopyStatus === "copied" ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <Link2 aria-hidden="true" className="size-4" />
            )}
            <span aria-live="polite">
              {linkCopyStatus === "copied"
                ? "Link copiato!"
                : linkCopyStatus === "failed"
                  ? "Copia bloccata"
                  : "Copia link IG"}
            </span>
          </Button>
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            aria-label="Esci"
            title="Esci"
            className="grid size-11 cursor-pointer place-items-center rounded-button text-muted transition-colors duration-200 hover:bg-blush hover:text-primary"
          >
            <LogOut aria-hidden="true" className="size-5" strokeWidth={1.7} />
          </button>
        </div>
      </header>

      {linkCopyStatus === "failed" && bookingUrl && (
        <div
          role="region"
          aria-label="Copia manuale link"
          className="border-b border-nude bg-blush px-4 py-2.5 min-[701px]:px-6"
        >
          <div className="mx-auto flex max-w-[960px] flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-primary-strong">
              Copia automatica bloccata — seleziona e copia il tuo link:
            </span>
            <input
              type="text"
              readOnly
              value={bookingUrl}
              aria-label="Link pubblico prenotazione"
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-input border border-field bg-card px-2.5 py-1.5 font-mono text-xs text-ink"
            />
            {onDismissCopyFallback && (
              <Button variant="neutral" onClick={onDismissCopyFallback} className="text-xs">
                Chiudi
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 min-[701px]:grid min-[701px]:grid-cols-[220px_minmax(0,1fr)]">
        {/* Sidebar desktop */}
        <aside className="hidden border-r border-line bg-card min-[701px]:block">
          <nav
            aria-label="Menu gestionale"
            className="sticky top-20 flex flex-col gap-1.5 px-3 py-6"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    cx(
                      "flex min-h-11 items-center gap-2.5 rounded-xl p-3 font-semibold no-underline transition-colors duration-200",
                      isActive
                        ? "bg-blush text-primary outline outline-1 outline-nude"
                        : "text-muted hover:bg-blush/60 hover:text-primary",
                    )
                  }
                >
                  <Icon aria-hidden="true" className="size-[21px] shrink-0" strokeWidth={1.7} />
                  <span className="flex-1">{item.label}</span>
                  {item.badge > 0 && (
                    <span className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {item.badge}
                      <span className="sr-only"> da gestire</span>
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </aside>

        <main className="mx-auto w-full min-w-0 max-w-[1120px] px-4 pb-[calc(105px+env(safe-area-inset-bottom))] pt-5 min-[701px]:p-8 min-[701px]:self-start">
          {children}
        </main>
      </div>

      {/* Bottom-nav mobile (PWA) */}
      <nav
        aria-label="Menu gestionale"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around gap-0.5 border-t border-line bg-card px-1 pb-[calc(7px+env(safe-area-inset-bottom))] pt-[7px] min-[701px]:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cx(
                  "relative flex min-h-11 flex-1 flex-col items-center justify-center gap-[3px] rounded-xl px-0.5 py-2 text-[11px] font-semibold no-underline transition-colors duration-200",
                  isActive ? "bg-blush text-primary" : "text-muted",
                )
              }
            >
              <Icon aria-hidden="true" className="size-[21px]" strokeWidth={1.7} />
              {item.badge > 0 && (
                <span className="absolute right-[22%] top-1 size-2 rounded-full bg-danger">
                  <span className="sr-only">{item.badge} da gestire</span>
                </span>
              )}
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <ConfirmDialog
        open={confirmLogout}
        title="Vuoi uscire da Aesthetic-Book?"
        message="Dovrai accedere nuovamente con email e password per aprire l'agenda."
        confirmLabel="Esci"
        cancelLabel="Resta nell'app"
        tone="danger"
        onCancel={() => setConfirmLogout(false)}
        onConfirm={() => {
          setConfirmLogout(false);
          onLogout();
        }}
      />
    </div>
  );
}
