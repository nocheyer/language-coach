"use client";

import { useState } from "react";
import { APP_NAME, TAGLINE } from "@/lib/app";

export default function LoginPage() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) document.cookie = `tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax; secure`;
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, password }),
    });
    setBusy(false);
    if (res.ok) window.location.href = "/";
    else setError("Wrong name or password");
  }

  const input = "w-full rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 px-3 py-3 placeholder-zinc-500 focus:border-blue-500 focus:outline-none";
  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={submit} className="w-full max-w-xs space-y-3 p-6">
        <img src="/icon-512.png" alt="" className="mx-auto h-16 w-16 rounded-2xl" />
        <h1 className="text-center text-4xl font-semibold tracking-tight">{APP_NAME}</h1>
        <p className="pb-2 text-center text-sm text-zinc-500">{TAGLINE}</p>
        <input type="text" autoFocus autoCapitalize="none" autoCorrect="off" autoComplete="username" value={name}
          onChange={(e) => setName(e.target.value)} placeholder="Name" className={input} />
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="Password" className={input} />
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button type="submit" disabled={busy || !name.trim() || !password} className="w-full rounded-xl bg-blue-600 py-3 font-medium text-white disabled:opacity-50">
          {busy ? "…" : "Log in"}
        </button>
      </form>
    </div>
  );
}
