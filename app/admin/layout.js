"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const links = [
  { href: "/admin", label: "Bookings", icon: "📋", short: "Bookings" },
  { href: "/admin/cash", label: "Cash booking", icon: "💵", short: "Cash" },
  { href: "/admin/clients", label: "Clients", icon: "👥", short: "Clients" },
  { href: "/admin/waitlist", label: "Waitlist", icon: "⏳", short: "Waitlist" },
  { href: "/admin/money", label: "Money", icon: "💰", short: "Money" },
  { href: "/admin/promos", label: "Promo codes", icon: "🏷️", short: "Promos" },
  { href: "/admin/site", label: "Banner & availability", icon: "📢", short: "Site" },
  { href: "/admin/calendar", label: "Calendar", icon: "📅", short: "Calendar" },
];

const input =
  "w-full rounded-lg border border-white/15 bg-[#11100f] px-3 py-2.5 text-sm text-[#f4eee6] outline-none focus:border-[#d6b36a]";
const goldBtn =
  "w-full rounded-lg bg-[#d6b36a] px-4 py-2.5 text-sm font-bold text-[#11100f] disabled:opacity-50";

function SignInForm({ onDone }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }
    onDone();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0c0b0a] px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-[#d6b36a]/20 bg-[#181614] p-6 shadow-xl"
      >
        <div className="text-center">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#d6b36a]">
            Owner
          </p>
          <h1 className="mt-1 font-serif text-2xl text-[#f4eee6]">Freddy Nails</h1>
          <p className="mt-1 text-sm text-[#9f978f]">Sign in to continue</p>
        </div>

        <input
          className={input}
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />

        <div className="relative">
          <input
            className={`${input} pr-11`}
            type={showPassword ? "text" : "password"}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#a79a87] transition-colors hover:text-[#d6b36a]"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>

        {error && <p className="text-sm text-[#e39a96]">{error}</p>}

        <button className={goldBtn} disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <p className="text-center text-xs text-[#9f978f]">
          <Link href="/" className="hover:text-[#d6b36a]">
            ← Back to site
          </Link>
        </p>
      </form>
    </div>
  );
}

function isActive(pathname, href) {
  if (href === "/admin") return pathname === "/admin";
  return pathname.startsWith(href);
}

export default function AdminLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSignedIn(!!data.session);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setSignedIn(!!session);
      setReady(true);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
    setSignedIn(false);
    router.replace("/admin");
  }

  // Still checking session
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c0b0a] text-[#c9c0b6]">
        <p className="text-sm">Loading…</p>
      </div>
    );
  }

  // Not signed in → clean login only (no menus)
  if (!signedIn) {
    return <SignInForm onDone={() => setSignedIn(true)} />;
  }

  // Signed in → stable shell
  return (
    <div className="flex min-h-screen flex-col bg-[#0c0b0a] text-[#f4eee6] md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden w-[220px] shrink-0 flex-col border-r border-white/10 bg-[#141210] md:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d6b36a]/20 text-lg">
            ⚙️
          </div>
          <div>
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[#d6b36a]">
              Owner
            </p>
            <p className="text-sm font-semibold text-[#f4eee6]">Freddy Nails</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {links.map(({ href, label, icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#d6b36a]/15 text-[#d6b36a]"
                        : "text-[#c9c0b6] hover:bg-white/[0.06] hover:text-[#d6b36a]"
                    }`}
                  >
                    <span className="text-base opacity-90">{icon}</span>
                    <span>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="space-y-2 border-t border-white/10 px-4 py-4">
          <button
            onClick={signOut}
            className="w-full text-left text-xs font-semibold text-[#a79a87] transition-colors hover:text-[#e39a96]"
          >
            Sign out
          </button>
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-semibold text-[#a79a87] transition-colors hover:text-[#d6b36a]"
          >
            ← Back to site
          </Link>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-h-screen flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0c0b0a]/95 px-4 py-3 backdrop-blur-md md:hidden">
          <div>
            <p className="text-[0.6rem] font-bold uppercase tracking-[0.18em] text-[#d6b36a]">
              Owner
            </p>
            <p className="text-sm font-semibold leading-tight">Freddy Nails</p>
          </div>
          <button
            onClick={signOut}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#c9c0b6]"
          >
            Sign out
          </button>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto pb-24 md:pb-8">
          <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8">{children}</div>
        </main>

        {/* Mobile bottom tab bar */}
        <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#141210]/98 backdrop-blur-md md:hidden">
          <ul className="flex items-stretch justify-between px-1">
            {links.slice(0, 5).map(({ href, short, icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href} className="flex-1">
                  <Link
                    href={href}
                    className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[0.65rem] font-medium ${
                      active ? "text-[#d6b36a]" : "text-[#9f978f]"
                    }`}
                  >
                    <span className="text-lg leading-none">{icon}</span>
                    <span className="leading-none">{short}</span>
                  </Link>
                </li>
              );
            })}
            {/* More menu for remaining items */}
            <li className="flex-1">
              <details className="relative">
                <summary
                  className={`flex cursor-pointer list-none flex-col items-center justify-center gap-0.5 py-2.5 text-[0.65rem] font-medium ${
                    links.slice(5).some((l) => isActive(pathname, l.href))
                      ? "text-[#d6b36a]"
                      : "text-[#9f978f]"
                  }`}
                >
                  <span className="text-lg leading-none">⋯</span>
                  <span className="leading-none">More</span>
                </summary>
                <div className="absolute bottom-full right-0 mb-2 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#1a1816] shadow-xl">
                  {links.slice(5).map(({ href, label, icon }) => {
                    const active = isActive(pathname, href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        className={`flex items-center gap-2 px-4 py-3 text-sm ${
                          active
                            ? "bg-[#d6b36a]/15 text-[#d6b36a]"
                            : "text-[#c9c0b6] hover:bg-white/5"
                        }`}
                      >
                        <span>{icon}</span>
                        <span>{label}</span>
                      </Link>
                    );
                  })}
                  <Link
                    href="/"
                    className="flex items-center gap-2 border-t border-white/10 px-4 py-3 text-sm text-[#a79a87]"
                  >
                    ← Back to site
                  </Link>
                </div>
              </details>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
