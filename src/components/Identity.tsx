"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logout } from "./pilot/Forms";

export function Brand() {
  return (
    <Link href="/" aria-label="SokalBela Parts AI home" className="brand">
      <span className="mark" aria-hidden="true">
        S
      </span>
      <span>
        SokalBela <b>Parts AI</b>
      </span>
    </Link>
  );
}

export function Header() {
  const pilotOnly = process.env.NEXT_PUBLIC_PILOT_ONLY === "1";
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const [user, setUser] = useState<{ name: string } | null>(null);

  useEffect(() => {
    if (pilotOnly) return;
    let request: AbortController | undefined;
    const refresh = async () => {
      request?.abort();
      const active = new AbortController();
      request = active;
      try {
        const response = await fetch("/api/navigation-session", {
          cache: "no-store",
          signal: active.signal,
        });
        const data = response.ok ? await response.json() : null;
        if (!active.signal.aborted) setUser(data?.user ?? null);
      } catch {
        if (!active.signal.aborted) setUser(null);
      }
    };
    void refresh();
    window.addEventListener("partsai-session-changed", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      request?.abort();
      window.removeEventListener("partsai-session-changed", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [pathname, pilotOnly]);

  return (
    <header className="masthead">
      <div
        className="nav-wrap account-header"
        onKeyDown={(e) => {
          if (e.key === "Escape" && menuOpen) {
            setMenuOpen(false);
            toggle.current?.focus();
          }
        }}
      >
        <Brand />
        <button
          type="button"
          ref={toggle}
          className="button secondary menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          Menu
        </button>
        <nav
          id="main-navigation"
          aria-label="Main navigation"
          className="main-nav"
          data-expanded={menuOpen}
          onClick={() => setMenuOpen(false)}
        >
          <Link href={pilotOnly ? "/#search" : "/discover/"}>
            {pilotOnly ? "Catalogue" : "Find parts"}
          </Link>
          {!pilotOnly && <Link href="/suppliers/">Find suppliers</Link>}
          <Link href="/#workflow">How it works</Link>

          {pilotOnly && <Link href="/pilot/supplier/">Join as a Supplier</Link>}
        </nav>
        {!pilotOnly && (
          <nav aria-label="Account navigation" className="account-nav">
            {user ? (
              <>
                <Link className="button primary" href="/dashboard/">
                  Dashboard
                </Link>
                <Link className="button secondary" href="/workspace/#profile">
                  Profile
                </Link>
                <Logout className="button secondary" redirectToWorkspace />
              </>
            ) : (
              <>
                <Link
                  className="button secondary"
                  href="/workspace/?mode=signin"
                >
                  Sign In
                </Link>
                <Link
                  className="button primary"
                  href="/workspace/?mode=register"
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer>
      <div className="content foot">
        <Brand />
        <nav aria-label="Footer">
          {process.env.NEXT_PUBLIC_PILOT_ONLY !== "1" && (
            <>
              <Link href="/services/">Business services</Link>
              <Link href="/supplier/">Supplier portal</Link>
            </>
          )}
          <Link href="/pilot/demo/">Contact</Link>
          <Link href="/privacy/">Privacy</Link>
          <Link href="/terms/">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
