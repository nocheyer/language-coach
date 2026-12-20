import Link from "next/link";
import AskBox from "@/components/AskBox";
import ChangePassword from "@/components/ChangePassword";
import LogoutButton from "@/components/LogoutButton";
import { LESSONS } from "@/content/lessons";
import { weekFocus } from "@/lib/coach";
import { strings } from "@/lib/i18n";
import { currentLearner } from "@/lib/learner";
import { deckStats } from "@/lib/srs";
import { viewerTz } from "@/lib/time";
import { dayStatus } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function Learn() {
  const learner = await currentLearner();
  const S = strings(learner.language);
  const tz = await viewerTz();
  const st = await dayStatus(learner.id, tz);
  const deck = await deckStats(learner.id, st.today);
  const wk = weekFocus(learner, st.today);
  return (
    <div className="space-y-6 pt-5">
      <header>
        <h1 className="text-2xl font-bold">{S.learnTitle}</h1>
        <p className="text-sm text-zinc-400">Ask anything: a word you heard, how to say something, a slang question.</p>
      </header>
      <AskBox placeholder={S.askPlaceholder} />

      <section className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-zinc-900 p-3"><p className="text-lg font-semibold">{learner.level}</p><p className="text-[11px] text-zinc-500">{S.level}</p></div>
        <div className="rounded-xl bg-zinc-900 p-3"><p className="text-lg font-semibold">{deck.known}<span className="text-sm text-zinc-500">/{deck.total}</span></p><p className="text-[11px] text-zinc-500">phrases known</p></div>
        <div className="rounded-xl bg-zinc-900 p-3"><p className="text-lg font-semibold">{st.talkMinWeek}</p><p className="text-[11px] text-zinc-500">min talked, 7 days</p></div>
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-zinc-400">{S.week} {wk.week} · {wk.focus}</h2>
        <div className="divide-y divide-zinc-800 rounded-2xl bg-zinc-900">
          {(LESSONS[learner.language] ?? []).map((m) => (
            <Link key={m.slug} href={`/learn/${m.slug}`} className="flex items-center gap-3 px-4 py-3">
              <span className="w-6 text-sm text-zinc-500">{m.num}</span>
              <span className="text-sm">{m.title}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-1 text-sm text-zinc-400">
        <h2 className="font-medium text-zinc-300">Your day (about an hour, mostly hands-free)</h2>
        <p>1. <b className="text-zinc-200">{S.blocks.listen}</b>: the morning episode, repeat part 2 out loud.</p>
        <p>2. <b className="text-zinc-200">{S.blocks.talk}</b>: 10 to 15 minutes with {learner.partner_name}.</p>
        <p>3. <b className="text-zinc-200">{S.blocks.drill}</b>: the drill, out loud.</p>
        <p>4. <b className="text-zinc-200">{S.blocks.memo}</b>: answer the episode&apos;s prompt.</p>
        <p className="text-zinc-500">Busy day? The episode alone keeps the streak.</p>
      </section>
      <ChangePassword />
      <LogoutButton label={S.logout} />
    </div>
  );
}
