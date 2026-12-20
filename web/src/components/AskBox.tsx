"use client";

import { useState } from "react";
import { marked } from "marked";
import { Loader2, Plus, Search } from "lucide-react";

type Res = { answer_md: string; cards: { target: string; native: string; register?: string }[] };

export default function AskBox({ placeholder }: { placeholder: string }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Res | null>(null);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [err, setErr] = useState("");

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setErr("");
    setRes(null);
    setAdded({});
    try {
      const j = await (await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }) })).json();
      if (j.error) throw new Error(j.error);
      setRes(j);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function add(c: Res["cards"][number]) {
    await fetch("/api/cards", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...c, tags: ["ask"], source: "ask" }) });
    setAdded((a) => ({ ...a, [c.target]: true }));
  }

  return (
    <div className="space-y-3">
      <form onSubmit={ask} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-3 text-[15px] placeholder-zinc-500 focus:border-blue-500 focus:outline-none"
        />
        <button disabled={busy} className="flex w-12 items-center justify-center rounded-xl bg-blue-600 text-white disabled:opacity-50" aria-label="Ask">
          {busy ? <Loader2 size={20} className="animate-spin" /> : <Search size={20} />}
        </button>
      </form>
      {err && <p className="text-sm text-red-300">{err}</p>}
      {res && (
        <div className="space-y-3 rounded-2xl bg-zinc-900 p-4">
          <div className="prose-lesson text-sm" dangerouslySetInnerHTML={{ __html: marked.parse((res.answer_md ?? "").replace(/</g, "&lt;").replace(/>/g, "&gt;"), { async: false }) as string }} />
          {res.cards?.map((c) => (
            <button key={c.target} disabled={added[c.target]} onClick={() => add(c)} className="flex w-full items-center gap-2 rounded-xl bg-zinc-800 px-3 py-2.5 text-left text-sm disabled:opacity-60">
              <Plus size={16} className="shrink-0 text-blue-300" />
              <span className="flex-1"><b>{c.target}</b> <span className="text-zinc-400">= {c.native}</span></span>
              {added[c.target] && <span className="text-xs text-green-300">added</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
