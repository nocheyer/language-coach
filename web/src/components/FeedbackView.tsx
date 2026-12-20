import type { Feedback } from "@/lib/db";
import { strings, type Lang } from "@/lib/i18n";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-zinc-900 p-4">
      <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</h3>
      {children}
    </section>
  );
}

export default function FeedbackView({ fb, transcript, lang, partner }: { fb: Feedback; transcript?: { role: string; message: string }[] | null; lang: Lang; partner: string }) {
  const S = strings(lang);
  return (
    <div className="space-y-3">
      {fb.one_focus && (
        <div className="rounded-2xl border border-blue-500/40 bg-blue-500/10 p-4">
          <p className="text-xs uppercase tracking-wide text-blue-300">The one thing</p>
          <p className="mt-1 font-medium leading-snug">{fb.one_focus}</p>
        </div>
      )}
      {fb.summary && <p className="px-1 text-sm text-zinc-300">{fb.summary}</p>}
      {fb.level_estimate && (
        <p className="px-1 text-sm text-zinc-400">
          Level today: <span className="font-semibold text-zinc-100">{fb.level_estimate.cefr_speaking}</span> · {fb.level_estimate.why}
        </p>
      )}
      {!!fb.did_well?.length && (
        <Section title={S.didWell}>
          <ul className="space-y-1.5 text-sm">{fb.did_well.map((d, i) => <li key={i}>✓ {d}</li>)}</ul>
        </Section>
      )}
      {fb.natural_version && (
        <Section title={`How ${S.native} would say it`}>
          <p className="text-[15px] font-medium leading-relaxed text-blue-200">{fb.natural_version}</p>
          <p className="mt-2 text-xs text-zinc-500">Read it out loud twice, then record again without looking.</p>
        </Section>
      )}
      {!!fb.corrections?.length && (
        <Section title={S.corrections}>
          <ul className="space-y-3">
            {fb.corrections.map((c, i) => (
              <li key={i} className="text-sm">
                <p><span className="text-red-300 line-through decoration-red-400/60">{c.said}</span></p>
                <p className="font-semibold text-green-300">→ {c.better}</p>
                <p className="text-[13px] text-zinc-500">{c.why}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!!fb.pronunciation?.length && (
        <Section title={S.pronunciation}>
          <ul className="space-y-3 text-sm">
            {fb.pronunciation.map((p, i) => (
              <li key={i}>
                <span className="font-semibold">{p.word}</span>: {p.issue}
                <p className="text-[13px] text-zinc-400">Tip: {p.tip}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {fb.fluency && (
        <Section title={S.fluency}>
          <p className="text-sm text-zinc-300">
            ~{fb.fluency.est_words_per_min ?? "?"} words/min · {fb.fluency.hesitations ?? "?"} hesitations
            {fb.fluency.native_fillers?.length ? ` · fillers from your language: ${fb.fluency.native_fillers.join(", ")}` : ""}
          </p>
          {fb.fluency.comment && <p className="mt-1 text-[13px] text-zinc-500">{fb.fluency.comment}</p>}
        </Section>
      )}
      {typeof fb.talk_share_pct === "number" && fb.talk_share_pct > 0 && (
        <p className="px-1 text-sm text-zinc-400">You did {fb.talk_share_pct}% of the talking (aim for 60%+).</p>
      )}
      {!!fb.new_cards?.length && (
        <Section title="Added to your phrases">
          <ul className="space-y-1.5 text-sm">
            {fb.new_cards.map((c, i) => <li key={i}><span className="font-semibold">{c.target}</span> <span className="text-zinc-400">= {c.native}</span></li>)}
          </ul>
        </Section>
      )}
      {fb.verbatim && (
        <details className="rounded-2xl bg-zinc-900 p-4">
          <summary className="text-sm font-medium text-zinc-300">What you said</summary>
          <p className="mt-2 text-sm text-zinc-400">{fb.verbatim}</p>
        </details>
      )}
      {!!transcript?.length && (
        <details className="rounded-2xl bg-zinc-900 p-4">
          <summary className="text-sm font-medium text-zinc-300">Transcript</summary>
          <div className="mt-2 space-y-1.5 text-sm">
            {transcript.map((t, i) => (
              <p key={i} className={t.role === "user" ? "text-blue-300" : "text-zinc-300"}>
                <span className="text-zinc-500">{t.role === "user" ? S.you : partner}: </span>{t.message}
              </p>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
