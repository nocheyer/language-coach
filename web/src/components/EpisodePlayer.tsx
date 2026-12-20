"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { strings, type Lang } from "@/lib/i18n";

type Chapters = { dialogue?: number; shadow?: number; drill?: number };

function fmt(s: number) {
  if (!isFinite(s)) return "0:00";
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

export default function EpisodePlayer({ src, title, chapters, lang }: { src: string; title: string; chapters?: Chapters; lang: Lang }) {
  const S = strings(lang);
  const a = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  const reported = useRef(false);

  function seek(d: number) {
    if (a.current) a.current.currentTime = Math.max(0, a.current.currentTime + d);
  }

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    const el = a.current;
    const skip = (d: number) => el && (el.currentTime = Math.max(0, el.currentTime + d));
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: S.appName, artwork: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }] });
    navigator.mediaSession.setActionHandler("seekbackward", () => skip(-10));
    navigator.mediaSession.setActionHandler("seekforward", () => skip(10));
  }, [title, S.appName]);
  function jump(s?: number) {
    if (a.current && s !== undefined) {
      a.current.currentTime = s;
      a.current.play();
    }
  }
  function toggle() {
    if (!a.current) return;
    if (a.current.paused) a.current.play();
    else a.current.pause();
  }
  function onTime() {
    const el = a.current!;
    setT(el.currentTime);
    if (!reported.current && el.duration && el.currentTime / el.duration > 0.8) {
      reported.current = true;
      fetch("/api/activity", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "listen", title, durationS: Math.round(el.duration) }) });
    }
  }
  function cycleRate() {
    const next = rate === 1 ? 0.85 : rate === 0.85 ? 0.75 : 1;
    setRate(next);
    if (a.current) a.current.playbackRate = next;
  }

  const parts: { label: string; at?: number }[] = [
    { label: S.chapters[0], at: chapters?.dialogue ?? 0 },
    { label: S.chapters[1], at: chapters?.shadow },
    { label: S.chapters[2], at: chapters?.drill },
  ];
  const current = parts.reduce((acc, p, i) => (p.at !== undefined && t >= p.at - 0.5 ? i : acc), 0);

  return (
    <div className="rounded-2xl bg-zinc-900 p-4">
      <audio
        ref={a}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={onTime}
        onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
      />
      <div className="flex items-center justify-center gap-6">
        <button onClick={() => seek(-10)} aria-label="Back 10 seconds" className="text-zinc-400 active:text-zinc-100"><RotateCcw size={26} /></button>
        <button onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-white active:scale-95">
          {playing ? <Pause size={30} /> : <Play size={30} className="ml-1" />}
        </button>
        <button onClick={() => seek(10)} aria-label="Forward 10 seconds" className="text-zinc-400 active:text-zinc-100"><RotateCw size={26} /></button>
      </div>
      <input
        type="range"
        min={0}
        max={dur || 1}
        step={0.5}
        value={t}
        onChange={(e) => a.current && (a.current.currentTime = Number(e.target.value))}
        className="mt-4 w-full accent-blue-500"
      />
      <div className="flex justify-between text-xs text-zinc-500">
        <span>{fmt(t)}</span>
        <button onClick={cycleRate} className="rounded-md bg-zinc-800 px-2 py-0.5 text-zinc-300">{rate}×</button>
        <span>{fmt(dur)}</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {parts.map((p, i) => (
          <button
            key={p.label}
            disabled={p.at === undefined}
            onClick={() => jump(p.at)}
            className={`rounded-lg py-2 text-xs ${current === i && (playing || t > 0) ? "bg-blue-600/25 text-blue-300" : "bg-zinc-800 text-zinc-300"} disabled:opacity-40`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
