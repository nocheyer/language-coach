import Link from "next/link";
import { sql, type Session } from "@/lib/db";
import { strings } from "@/lib/i18n";
import { currentLearner } from "@/lib/learner";

export const dynamic = "force-dynamic";

const ICON: Record<string, string> = { memo: "🎙️", talk: "📞", drill: "🃏" };

export default async function FeedbackList() {
  const learner = await currentLearner();
  const S = strings(learner.language);
  const rows = (await sql`select id, created_at, kind, title, status, duration_s, feedback from sessions
                          where learner = ${learner.id} and kind in ('memo','talk','drill') order by created_at desc limit 60`) as unknown as Session[];
  return (
    <div className="space-y-4 pt-5">
      <h1 className="text-2xl font-bold">{S.feedbackTitle}</h1>
      {!rows.length && <p className="text-sm text-zinc-400">Nothing yet. Record a memo on the {S.tabs.today} tab or call {learner.partner_name}.</p>}
      <div className="divide-y divide-zinc-800 rounded-2xl bg-zinc-900">
        {rows.map((r) => {
          const when = new Date(r.created_at).toLocaleDateString(S.locale, { day: "numeric", month: "short" });
          const sub =
            r.kind === "drill"
              ? `${r.feedback?.drill?.right ?? 0} ✓ · ${r.feedback?.drill?.wrong ?? 0} ✗`
              : r.status === "pending" ? "…" : r.status === "error" ? "error" : r.feedback?.one_focus ?? r.feedback?.summary ?? "";
          const inner = (
            <div className="flex gap-3 px-4 py-3">
              <span className="text-xl">{ICON[r.kind] ?? "•"}</span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2">
                  <p className="truncate text-sm font-medium">{r.title ?? r.kind}</p>
                  <span className="shrink-0 text-xs text-zinc-500">{when}{r.duration_s ? ` · ${Math.max(1, Math.round(r.duration_s / 60))} min` : ""}</span>
                </div>
                <p className="line-clamp-2 text-[13px] text-zinc-500">{sub}</p>
              </div>
            </div>
          );
          return r.kind === "drill" ? <div key={r.id}>{inner}</div> : <Link key={r.id} href={`/feedback/${r.id}`}>{inner}</Link>;
        })}
      </div>
    </div>
  );
}
