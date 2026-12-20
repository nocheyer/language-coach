"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Eye, Loader2, Volume2, X } from "lucide-react";
import { strings, type Lang } from "@/lib/i18n";

type Card = { id: string; target: string; native: string; note: string; register: string; step: number; audio_url: string | null };

export default function Drill({ lang, partner }: { lang: Lang; partner: string }) {
  const S = strings(lang);
  const REG = S.register;
  const [queue, setQueue] = useState<Card[] | null>(null);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<{ right: number; wrong: number } | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const urls = useRef<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/cards?n=15").then((r) => r.json()).then((j) => setQueue(j.cards ?? []));
  }, []);

  async function play(c: Card) {
    try {
      setLoadingAudio(true);
      let url = urls.current[c.id] ?? c.audio_url;
      if (!url) {
        const j = await (await fetch(`/api/cards/audio?id=${c.id}`)).json();
        url = j.url;
      }
      if (!url) return;
      urls.current[c.id] = url;
      if (!audio.current) audio.current = new Audio();
      audio.current.src = url;
      await audio.current.play();
    } finally {
      setLoadingAudio(false);
    }
  }

  function reveal(c: Card) {
    setShown(true);
    play(c);
  }

  async function answer(ok: boolean) {
    if (!queue) return;
    const c = queue[i];
    // First answer counts for the schedule; a miss comes back once at the end of this session.
    const first = !(c.id in results);
    const next = { ...results, ...(first ? { [c.id]: ok } : {}) };
    setResults(next);
    const q = !ok && first ? [...queue, c] : queue;
    if (q !== queue) setQueue(q);
    setShown(false);
    if (i + 1 < q.length) setI(i + 1);
    else {
      const body = { results: Object.entries(next).map(([id, ok]) => ({ id, ok })) };
      const j = await (await fetch("/api/cards/grade", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      setDone({ right: j.right ?? 0, wrong: j.wrong ?? 0 });
    }
  }

  if (!queue) return <div className="flex min-h-[60vh] items-center justify-center text-zinc-400"><Loader2 className="animate-spin" /></div>;

  if (done || queue.length === 0) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
        <p className="text-5xl">{queue.length === 0 ? "🎉" : "💪"}</p>
        <h1 className="text-xl font-semibold">{queue.length === 0 ? S.nothingDue : S.wellDone}</h1>
        {done && <p className="text-zinc-400">{done.right} right, {done.wrong} to see again tomorrow</p>}
        <p className="max-w-xs text-sm text-zinc-500">New phrases come from your episodes, memos and calls with {partner}.</p>
        <Link href="/talk" className="mt-2 rounded-xl bg-blue-600 px-5 py-3 font-medium text-white">{S.practiceWith(partner)}</Link>
      </div>
    );
  }

  const c = queue[i];
  return (
    <div className="flex min-h-[80vh] flex-col pt-5">
      <div className="flex items-center justify-between text-sm text-zinc-500">
        <span>{S.tabs.drill}</span>
        <span>{i + 1} / {queue.length}</span>
      </div>
      <div className="mt-2 h-1 rounded bg-zinc-800"><div className="h-1 rounded bg-blue-500" style={{ width: `${(i / queue.length) * 100}%` }} /></div>

      <div className="flex flex-1 flex-col justify-center gap-6 py-8">
        <div className="text-center">
          <p className="text-xs uppercase tracking-wide text-zinc-500">{c.step === 0 ? S.drillNew : S.drillReview} · {S.sayIt}</p>
          <p className="mt-3 text-2xl font-medium leading-snug">{c.native}</p>
          {REG[c.register] && <span className="mt-2 inline-block rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">{REG[c.register]}</span>}
        </div>
        {shown && (
          <div className="text-center">
            <p className="text-2xl font-semibold text-blue-300 leading-snug">{c.target.replace(/\s*\[[^\]]+\]\s*/g, " ")}</p>
            {c.note && <p className="mt-2 text-sm text-zinc-500">{c.note}</p>}
            <button onClick={() => play(c)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-zinc-800 px-4 py-2 text-sm text-zinc-200">
              {loadingAudio ? <Loader2 size={16} className="animate-spin" /> : <Volume2 size={16} />} {S.listen}
            </button>
          </div>
        )}
      </div>

      <div className="pb-4">
        {!shown ? (
          <button onClick={() => reveal(c)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-800 py-4 text-lg font-medium">
            <Eye size={20} /> Say it out loud, then tap
          </button>
        ) : (
          <div className="flex gap-3">
            <button onClick={() => answer(false)} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-red-600/20 py-4 font-medium text-red-300 ring-1 ring-red-500/40">
              <X size={20} /> {S.missed}
            </button>
            <button onClick={() => answer(true)} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-green-600/20 py-4 font-medium text-green-300 ring-1 ring-green-500/40">
              <Check size={20} /> {S.knewIt}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
