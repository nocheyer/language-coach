import Link from "next/link";
import { Check, Flame } from "lucide-react";
import EpisodeView from "@/components/EpisodeView";
import { weekFocus } from "@/lib/coach";
import { strings } from "@/lib/i18n";
import { currentLearner } from "@/lib/learner";
import { deckStats } from "@/lib/srs";
import { viewerTz } from "@/lib/time";
import { dayStatus, latestEpisode, recentEpisodes } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function Today() {
  const learner = await currentLearner();
  const S = strings(learner.language);
  const tz = await viewerTz();
  const st = await dayStatus(learner.id, tz);
  const [ep, recent, deck] = await Promise.all([
    latestEpisode(learner.id, st.today),
    recentEpisodes(learner.id, st.today, 8),
    deckStats(learner.id, st.today),
  ]);
  const wk = weekFocus(learner, st.today);
  const blocks = [
    { done: st.listened, label: S.blocks.listen, sub: "today's episode", href: "#episode" },
    { done: st.talked, label: S.blocks.talk, sub: `call ${learner.partner_name}`, href: "/talk" },
    { done: st.drilled, label: S.blocks.drill, sub: deck.due ? `${Math.min(deck.due, 15)} today` : "all done", href: "/drill" },
    { done: st.memo, label: S.blocks.memo, sub: "answer the prompt", href: "#episode" },
  ];

  return (
    <div className="space-y-5 pt-5">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">{S.hello(learner.name)}</h1>
          <p className="text-sm text-zinc-400">{S.week} {wk.week} · {wk.focus}</p>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-orange-500/15 px-3 py-1 text-sm font-semibold text-orange-300">
          <Flame size={16} /> {st.streak}
        </div>
      </header>

      <div className="grid grid-cols-4 gap-2">
        {blocks.map((b) => (
          <Link key={b.label} href={b.href} className={`rounded-xl p-2.5 text-center ${b.done ? "bg-green-500/15" : "bg-zinc-900"}`}>
            <div className={`mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full ${b.done ? "bg-green-600 text-white" : "border border-zinc-600"}`}>
              {b.done && <Check size={14} strokeWidth={3} />}
            </div>
            <p className="text-[13px] font-medium">{b.label}</p>
            <p className="text-[10px] leading-tight text-zinc-500">{b.sub}</p>
          </Link>
        ))}
      </div>

      <section id="episode">
        {ep ? (
          <EpisodeView ep={ep} learner={learner} />
        ) : (
          <p className="rounded-xl bg-zinc-900 p-4 text-sm text-zinc-400">
            Your first episode arrives tomorrow morning. Meanwhile, call {learner.partner_name} or do the {S.blocks.drill} drill.
          </p>
        )}
      </section>

      {recent.length > 1 && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-zinc-400">{S.previousEpisodes}</h3>
          <div className="divide-y divide-zinc-800 rounded-2xl bg-zinc-900">
            {recent.slice(1).map((e) => (
              <Link key={e.date} href={`/episodes/${e.date}`} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{e.title}</span>
                <span className="text-xs text-zinc-500">{e.date.slice(5)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
