import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { Check, Link2, LogOut } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button, cx } from "./ui";

export interface ShellNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Numero di elementi da gestire (0 = nessun badge). */
  badge: number;
}

interface AppShellProps {
  studioName: string;
  navItems: ShellNavItem[];
  linkCopied: boolean;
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
  navItems,
  linkCopied,
  onCopyLink,
  onLogout,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen overflow-x-clip bg-canvas text-ink">
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-card px-4 py-3 min-[701px]:px-6 min-[701px]:py-4">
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
            <p className="truncate text-[8px] tracking-[1px] text-muted min-[701px]:text-[10px]">
              BEAUTY BUSINESS MANAGEMENT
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
            {linkCopied ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <Link2 aria-hidden="true" className="size-4" />
            )}
            <span aria-live="polite">{linkCopied ? "Link copiato!" : "Link Bio IG"}</span>
          </Button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Esci"
            title="Esci"
            className="grid size-11 cursor-pointer place-items-center rounded-button text-muted transition-colors duration-200 hover:bg-blush hover:text-primary"
          >
            <LogOut aria-hidden="true" className="size-5" strokeWidth={1.7} />
          </button>
        </div>
      </header>

      <div className="min-[701px]:grid min-[701px]:grid-cols-[220px_minmax(0,1fr)]">
        {/* Sidebar desktop */}
        <nav
          aria-label="Menu gestionale"
          className="sticky top-[77px] hidden h-[calc(100vh-77px)] flex-col gap-1.5 self-start border-r border-line bg-card px-3 py-6 min-[701px]:flex"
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
                  <span
                    aria-label={`${item.badge} da gestire`}
                    className="rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white"
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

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
                <span
                  aria-label={`${item.badge} da gestire`}
                  className="absolute right-[22%] top-1 size-2 rounded-full bg-danger"
                />
              )}
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
