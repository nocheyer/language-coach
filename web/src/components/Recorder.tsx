"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mic, RotateCcw, Send, Square } from "lucide-react";
import { strings, type Lang } from "@/lib/i18n";

const MAX_SECS = 240;

function pickMime() {
  if (typeof MediaRecorder === "undefined") return "";
  for (const m of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"]) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

// Records on the phone and posts the audio straight to /api/memo, which stores it privately and reviews it.
export default function Recorder({ prompt, title, lang, partner }: { prompt?: string; title?: string; lang: Lang; partner: string }) {
  const S = strings(lang);
  const router = useRouter();
  const [state, setState] = useState<"idle" | "rec" | "done" | "sending" | "error">("idle");
  const [secs, setSecs] = useState(0);
  const [msg, setMsg] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blob = useRef<Blob | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function stop() {
    if (timer.current) clearInterval(timer.current);
    if (rec.current?.state === "recording") rec.current.stop();
  }

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = pickMime();
      const r = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        blob.current = new Blob(chunks.current, { type: r.mimeType || mime || "audio/mp4" });
        setUrl(URL.createObjectURL(blob.current));
        setState("done");
      };
      r.start(1000);
      rec.current = r;
      setSecs(0);
      timer.current = setInterval(() => setSecs((s) => {
        if (s + 1 >= MAX_SECS) stop();
        return s + 1;
      }), 1000);
      setState("rec");
    } catch {
      setMsg("Microphone blocked: allow microphone access for this app in Settings.");
      setState("error");
    }
  }

  async function send() {
    if (!blob.current) return;
    setState("sending");
    setMsg(S.partnerListening(partner));
    try {
      const type = blob.current.type.split(";")[0] || "audio/mp4";
      const ext = type.includes("webm") ? "webm" : type.includes("ogg") ? "ogg" : "m4a";
      const fd = new FormData();
      fd.append("audio", new File([blob.current], `memo.${ext}`, { type }));
      if (prompt) fd.append("prompt", prompt);
      fd.append("title", title ?? "Voice memo");
      fd.append("durationS", String(secs));
      const r = await fetch("/api/memo", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (j.id && !j.error) router.push(`/feedback/${j.id}`);
      else throw new Error(j.error ?? `upload failed (${r.status})`);
    } catch (e) {
      setMsg(`Problem: ${(e as Error).message}`);
      setState("error");
    }
  }

  const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  return (
    <div>
      {state === "idle" && (
        <button onClick={start} className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 font-medium text-white active:scale-[0.98]">
          <Mic size={20} /> {S.record}
        </button>
      )}
      {state === "rec" && (
        <button onClick={stop} className="flex w-full items-center justify-center gap-3 rounded-xl bg-red-600/20 py-3.5 font-medium text-red-300 ring-1 ring-red-500">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" /> {mmss} · <Square size={16} /> Stop
        </button>
      )}
      {state === "done" && (
        <div className="space-y-3">
          {url && <audio src={url} controls className="w-full" />}
          <div className="flex gap-2">
            <button onClick={() => { setState("idle"); setUrl(null); }} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-800 py-3 text-zinc-200">
              <RotateCcw size={18} /> {S.redo}
            </button>
            <button onClick={send} className="flex flex-[2] items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-medium text-white">
              <Send size={18} /> {S.send} ({mmss})
            </button>
          </div>
        </div>
      )}
      {state === "sending" && (
        <div className="flex items-center justify-center gap-2 py-3 text-zinc-300"><Loader2 className="animate-spin" size={18} /> {msg}</div>
      )}
      {state === "error" && (
        <div className="space-y-2">
          <p className="text-sm text-red-300">{msg}</p>
          <button onClick={() => setState(blob.current ? "done" : "idle")} className="w-full rounded-xl bg-zinc-800 py-3 text-zinc-200">{S.retry}</button>
        </div>
      )}
    </div>
  );
}
