import EpisodePlayer from "@/components/EpisodePlayer";
import Recorder from "@/components/Recorder";
import type { Episode } from "@/lib/db";
import { strings } from "@/lib/i18n";
import type { Learner } from "@/lib/learner";
import { mediaUrl } from "@/lib/media";

function clean(t: string) {
  return t.replace(/\s*\[[^\]]+\]\s*/g, " ").trim();
}

export default function EpisodeView({ ep, learner }: { ep: Episode; learner: Learner }) {
  const S = strings(learner.language);
  const s = ep.script;
  const names = s.names ?? {};
  const src = mediaUrl(ep.audio_url);
  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs uppercase tracking-wide text-zinc-500">
          {new Date(ep.date + "T12:00:00Z").toLocaleDateString(S.locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
          {ep.level ? ` · ${ep.level}` : ""}
        </p>
        <h2 className="mt-1 text-xl font-semibold">{ep.title}</h2>
        {ep.scene && <p className="mt-1 text-sm text-zinc-400">{ep.scene}</p>}
      </div>

      {src ? (
        <EpisodePlayer src={src} title={ep.title} chapters={s.chapters} lang={learner.language} />
      ) : (
        <p className="rounded-xl bg-zinc-900 p-4 text-sm text-zinc-400">Audio is still being made.</p>
      )}

      <p className="text-xs leading-relaxed text-zinc-500">
        Listen once without reading. Then read along. Then play part 2 and say each line out loud in the gap. Part 3: say
        the {S.langName} before you hear it.
      </p>

      <details className="rounded-2xl bg-zinc-900 p-4">
        <summary className="cursor-pointer font-medium">Transcript</summary>
        <div className="mt-3 space-y-3">
          {s.dialogue.map((l, i) => (
            <div key={i}>
              <p className="text-[15px] leading-snug">
                <span className="font-semibold text-blue-300">{names[l.speaker] ?? l.speaker}</span> {clean(l.target)}
              </p>
              {l.native && <p className="mt-0.5 text-[13px] italic text-zinc-500">{l.native}</p>}
            </div>
          ))}
        </div>
      </details>

      {!!s.notes?.length && (
        <details className="rounded-2xl bg-zinc-900 p-4" open>
          <summary className="cursor-pointer font-medium">{S.steal}</summary>
          <ul className="mt-3 space-y-2.5">
            {s.notes.map((n, i) => (
              <li key={i} className="text-sm">
                <span className="font-semibold">{n.target}</span> <span className="text-zinc-400">= {n.native}</span>
                {n.register && S.register[n.register] && (
                  <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] text-amber-300">{S.register[n.register]}</span>
                )}
                {n.why && <p className="mt-0.5 text-[13px] text-zinc-500">{n.why}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}

      {s.speaking_prompt && (
        <div className="space-y-3 rounded-2xl border border-blue-500/30 bg-blue-500/5 p-4">
          <p className="text-xs uppercase tracking-wide text-blue-300">{S.yourTurnPrompt} · {S.memoLength}</p>
          <p className="font-medium leading-snug">{s.speaking_prompt.target}</p>
          {s.speaking_prompt.native && <p className="text-sm italic text-zinc-400">{s.speaking_prompt.native}</p>}
          {!!s.speaking_prompt.useful?.length && (
            <div className="flex flex-wrap gap-1.5">
              {s.speaking_prompt.useful.map((u) => (
                <span key={u} className="rounded-full bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200">{u}</span>
              ))}
            </div>
          )}
          <Recorder prompt={s.speaking_prompt.target} title={ep.title} lang={learner.language} partner={learner.partner_name} />
        </div>
      )}
    </div>
  );
}
