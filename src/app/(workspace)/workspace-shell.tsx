"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

type IconName =
  | "overview"
  | "queue"
  | "replies"
  | "leads"
  | "whatsapp"
  | "search"
  | "suppression"
  | "sent"
  | "settings";

const navItems: { label: string; href: string; icon: IconName; available: boolean }[] = [
  { label: "Overview", href: "/", icon: "overview", available: true },
  { label: "Approval queue", href: "/queue", icon: "queue", available: true },
  { label: "Replies", href: "/replies", icon: "replies", available: true },
  { label: "Leads", href: "/leads", icon: "leads", available: true },
  { label: "WhatsApp", href: "/whatsapp", icon: "whatsapp", available: true },
  { label: "Find leads", href: "/search", icon: "search", available: true },
  { label: "Suppression", href: "/suppression", icon: "suppression", available: true },
  { label: "Sent", href: "/sent", icon: "sent", available: true },
  { label: "Settings", href: "/settings", icon: "settings", available: true },
];

// Short labels so every tab fits on one row on small screens.
const MOBILE_LABELS: Record<string, string> = {
  Overview: "Home",
  "Approval queue": "Queue",
  "Find leads": "Search",
  Suppression: "Blocked",
};

function NavIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    queue: (
      <>
        <path d="M8 6h13M8 12h13M8 18h13" />
        <path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2" />
      </>
    ),
    leads: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20" />
      </>
    ),
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4.2 4.2" />
        <path d="M10.8 7.5v6.6M7.5 10.8h6.6" />
      </>
    ),
    suppression: (
      <path d="M12 3 20 6v5c0 4.8-3.2 8-8 10-4.8-2-8-5.2-8-10V6zM9 12l2 2 4-4" />
    ),
    replies: (
      <>
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
      </>
    ),
    whatsapp: (
      <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 20.5l1.6-5.5A8.4 8.4 0 1 1 21 11.5Z" />
    ),
    sent: (
      <>
        <path d="m22 2-7 20-4-9-9-4Z" />
        <path d="M22 2 11 13" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function Brand() {
  return (
    <Link href="/" className="brand-lockup sidebar-brand" aria-label="Fieldnote overview">
      <span className="brand-mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>fieldnote</span>
    </Link>
  );
}

function isNavItemActive(pathname: string, href: string) {
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}

const THEME_EVENT = "fieldnote-theme-change";

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.classList.toggle("light", !dark);
  window.dispatchEvent(new Event(THEME_EVENT));
}

// The <html> class is the source of truth; React subscribes to it.
function subscribeToTheme(onChange: () => void) {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}
const readTheme = () => document.documentElement.classList.contains("dark");
const serverTheme = () => false;

function ThemeToggle() {
  const isDark = useSyncExternalStore(subscribeToTheme, readTheme, serverTheme);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("fieldnote-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(savedTheme ? savedTheme === "dark" : prefersDark);
  }, []);

  function toggleTheme() {
    const nextTheme = isDark ? "light" : "dark";
    window.localStorage.setItem("fieldnote-theme", nextTheme);
    applyTheme(nextTheme === "dark");
  }

  return (
    <button
      className="icon-button theme-button"
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
      title={`Switch to ${isDark ? "light" : "dark"} theme`}
    >
      {isDark ? "☼" : "◐"}
    </button>
  );
}

export function WorkspaceShell({
  children,
  setup,
}: {
  children: ReactNode;
  setup: { done: number; total: number } | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const activeLabel =
    navItems.find((item) => isNavItemActive(pathname, item.href))?.label ?? "Overview";

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="workspace-frame">
      <aside className="sidebar">
        <Brand />
        <div className="sidebar-section-label">WORKSPACE</div>
        <nav aria-label="Main navigation" className="sidebar-nav">
          {navItems.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            if (!item.available) {
              return (
                <span
                  className="nav-item nav-item-disabled"
                  key={item.label}
                  aria-disabled="true"
                  title="Available in a later build phase"
                >
                  <NavIcon name={item.icon} />
                  <span>{item.label}</span>
                  <small>SOON</small>
                </span>
              );
            }
            return (
              <Link
                className={`nav-item${active ? " nav-item-active" : ""}`}
                href={item.href}
                key={item.label}
                aria-current={active ? "page" : undefined}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-note">
          <span className="sidebar-note-icon" aria-hidden="true">
            ✳
          </span>
          <p>
            Thoughtful outreach
            <br />
            starts with good research.
          </p>
        </div>
        <div className="sidebar-user">
          <div className="owner-avatar">E</div>
          <div className="owner-copy">
            <strong>Owner workspace</strong>
            <span>Private account</span>
          </div>
          <button
            className="signout-button"
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
          >
            ↗
          </button>
        </div>
      </aside>

      <div className="workspace-main">
        <header className="topbar">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{activeLabel}</strong>
          </div>
          <div className="topbar-actions">
            {setup ? (
              <Link
                className={`setup-badge${setup.done === setup.total ? " setup-badge-complete" : ""}`}
                href="/#setup"
                title="See what’s set up"
              >
                <span />{" "}
                {setup.done === setup.total
                  ? "Setup complete"
                  : `Setup ${setup.done} of ${setup.total}`}
              </Link>
            ) : null}
            <ThemeToggle />
            <button
              className="icon-button topbar-signout"
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
            >
              ↗
            </button>
          </div>
        </header>

        <main className="workspace-content">{children}</main>

        <nav className="mobile-tabbar" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            const content = (
              <>
                <NavIcon name={item.icon} />
                <span>{MOBILE_LABELS[item.label] ?? item.label}</span>
              </>
            );
            return item.available ? (
              <Link
                key={item.label}
                href={item.href}
                className={`mobile-tab${active ? " mobile-tab-active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                {content}
              </Link>
            ) : (
              <span
                key={item.label}
                className="mobile-tab mobile-tab-disabled"
                aria-disabled="true"
                title="Available in a later build phase"
              >
                {content}
              </span>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
