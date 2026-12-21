"use client";

import { useState } from "react";

const MIN = 12; // keep in step with PASSWORD_MIN in lib/auth.ts

export default function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, next }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) {
      setMsg({ ok: true, text: "Password changed. Other devices are logged out." });
      setCurrent("");
      setNext("");
    } else setMsg({ ok: false, text: j.error ?? "Couldn't change it." });
  }

  const input = "w-full rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-100 px-3 py-2.5 placeholder-zinc-500 focus:border-blue-500 focus:outline-none";
  if (!open) {
    return <button onClick={() => setOpen(true)} className="w-full rounded-xl bg-zinc-900 py-3 text-sm text-zinc-400">Change password</button>;
  }
  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl bg-zinc-900 p-4">
      <input type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
      <input type="password" autoComplete="new-password" placeholder={`New password (${MIN}+ characters)`} value={next} onChange={(e) => setNext(e.target.value)} className={input} />
      {msg && <p className={`text-sm ${msg.ok ? "text-green-300" : "text-red-300"}`}>{msg.text}</p>}
      <button disabled={busy || !current || next.length < MIN} className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-medium text-white disabled:opacity-50">
        {busy ? "…" : "Save new password"}
      </button>
    </form>
  );
}
