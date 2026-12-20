"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Captions, Loader2, Mic, PhoneOff } from "lucide-react";
import { strings, type Lang } from "@/lib/i18n";
import type { Scenario } from "@/lib/scenarios";

export default function TalkClient(props: { lang: Lang; partner: string; scenarios: Scenario[] }) {
  return (
    <ConversationProvider>
      <Talk {...props} />
    </ConversationProvider>
  );
}

type Line = { role: "user" | "agent"; text: string };

function Talk({ lang, partner, scenarios }: { lang: Lang; partner: string; scenarios: Scenario[] }) {
  const S = strings(lang);
  const router = useRouter();
  const [scenario, setScenario] = useState("free");
  const [phase, setPhase] = useState<"pick" | "connecting" | "live" | "finishing" | "error">("pick");
  const [err, setErr] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [captions, setCaptions] = useState(false);
  const [secs, setSecs] = useState(0);
  const convId = useRef<string | null>(null);
  const started = useRef<number>(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishing = useRef(false);

  const conversation = useConversation({
    onConnect: ({ conversationId }) => {
      convId.current = conversationId;
      started.current = Date.now();
      tick.current = setInterval(() => setSecs(Math.round((Date.now() - started.current) / 1000)), 1000);
      setPhase("live");
    },
    onDisconnect: () => {
      if (tick.current) clearInterval(tick.current);
      finish();
    },
    onMessage: (m) => {
      if (m.message) setLines((l) => [...l, { role: m.role === "user" ? "user" : "agent", text: m.message }]);
    },
    onError: (message) => {
      setErr(String(message));
    },
  });

  async function start() {
    setErr("");
    setLines([]);
    setSecs(0);
    finishing.current = false;
    setPhase("connecting");
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = await fetch("/api/talk/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario }) });
      const j = await r.json();
      if (!j.token) throw new Error(j.error ?? "no token");
      conversation.startSession({ conversationToken: j.token, connectionType: "webrtc", dynamicVariables: j.dynamicVariables });
    } catch (e) {
      setErr((e as Error).message.includes("Permission") ? "Allow microphone access for this app." : (e as Error).message);
      setPhase("error");
    }
  }

  async function finish() {
    if (finishing.current) return;
    finishing.current = true;
    const id = convId.current;
    const long = Date.now() - started.current > 15000;
    if (!id || !long) {
      setPhase("pick");
      return;
    }
    setPhase("finishing");
    try {
      const r = await fetch("/api/talk/finish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: id, scenario }) });
      const j = await r.json();
      if (j.id) router.push(`/feedback/${j.id}`);
      else throw new Error(j.error ?? "recap failed");
    } catch (e) {
      setErr((e as Error).message);
      setPhase("error");
    }
  }

  function hangUp() {
    conversation.endSession();
  }

  const mmss = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
  const sc = scenarios.find((s) => s.id === scenario) ?? scenarios[0];

  if (phase === "live" || phase === "connecting") {
    const speaking = conversation.isSpeaking;
    return (
      <div className="flex min-h-[80vh] flex-col pt-6">
        <div className="text-center">
          <p className="text-sm text-zinc-400">{sc.label}</p>
          <p className="mt-1 font-mono text-zinc-500">{phase === "connecting" ? S.connecting : mmss}</p>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <div className={`flex h-40 w-40 items-center justify-center rounded-full transition-all duration-300 ${speaking ? "scale-110 bg-blue-500/30 ring-8 ring-blue-500/20" : "bg-zinc-800 ring-4 ring-zinc-700"}`}>
            {phase === "connecting" ? <Loader2 className="animate-spin text-zinc-400" size={40} /> : <span className="text-5xl">{speaking ? "🗣️" : "👂"}</span>}
          </div>
          <p className="text-sm text-zinc-400">{phase === "connecting" ? "" : speaking ? S.partnerSpeaking(partner) : S.yourTurn}</p>
        </div>
        {captions && (
          <div className="mb-4 max-h-52 space-y-1.5 overflow-y-auto rounded-xl bg-zinc-900 p-3 text-sm">
            {lines.slice(-8).map((l, i) => (
              <p key={i} className={l.role === "agent" ? "text-zinc-200" : "text-blue-300"}>
                <span className="text-zinc-500">{l.role === "agent" ? partner : S.you}: </span>
                {l.text}
              </p>
            ))}
          </div>
        )}
        <p className="mb-3 text-center text-xs text-zinc-500">{S.stuckHint}</p>
        <div className="flex items-center justify-center gap-6 pb-4">
          <button onClick={() => setCaptions((c) => !c)} className={`flex h-14 w-14 items-center justify-center rounded-full ${captions ? "bg-zinc-100 text-zinc-950" : "bg-zinc-800 text-zinc-300"}`} aria-label="Captions">
            <Captions size={24} />
          </button>
          <button onClick={hangUp} className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white active:scale-95" aria-label="Hang up">
            <PhoneOff size={28} />
          </button>
        </div>
      </div>
    );
  }

  if (phase === "finishing") {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-zinc-300">
        <Loader2 className="animate-spin" size={32} />
        <p>{S.preparing(partner)}</p>
        <p className="text-xs text-zinc-500">About 20 to 40 seconds</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pt-5">
      <header>
        <h1 className="text-2xl font-bold">{S.talkTitle(partner)}</h1>
        <p className="text-sm text-zinc-400">A friend on the phone who speaks only {S.langName}. {partner} keeps you talking, corrects by rephrasing, and sends a recap when you hang up. Aim for 10 to 15 minutes.</p>
      </header>
      <div className="grid grid-cols-2 gap-2">
        {scenarios.map((s) => (
          <button key={s.id} onClick={() => setScenario(s.id)} className={`rounded-xl px-3 py-3 text-left text-sm ${scenario === s.id ? "bg-blue-600 text-white" : "bg-zinc-900 text-zinc-200"}`}>
            {s.label}
          </button>
        ))}
      </div>
      <p className="text-sm text-zinc-500">{sc.brief}</p>
      {err && <p className="text-sm text-red-300">{err}</p>}
      <button onClick={start} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-green-600 py-4 text-lg font-semibold text-white active:scale-[0.98]">
        <Mic size={22} /> {S.call(partner)}
      </button>
      <p className="text-center text-xs text-zinc-500">Use headphones or the speaker. Talk like you would to a friend; mistakes are the point.</p>
    </div>
  );
}
