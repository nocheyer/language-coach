import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import FeedbackView from "@/components/FeedbackView";
import Refresh from "@/components/Refresh";
import { sql, type Session } from "@/lib/db";
import { strings } from "@/lib/i18n";
import { currentLearner } from "@/lib/learner";
import { mediaUrl } from "@/lib/media";

export const dynamic = "force-dynamic";

export default async function FeedbackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const learner = await currentLearner();
  // Scoped to the logged-in learner: someone else's session id is simply not found.
  const rows = (await sql`select * from sessions where id = ${id} and learner = ${learner.id}`) as unknown as Session[];
  const s = rows[0];
  if (!s) notFound();
  const S = strings(learner.language);
  const when = new Date(s.created_at).toLocaleString(S.locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const audio = mediaUrl(s.audio_url);
  return (
    <div className="space-y-4 pt-5">
      <Link href="/feedback" className="inline-flex items-center gap-1 text-sm text-zinc-400"><ChevronLeft size={16} /> {S.feedbackTitle}</Link>
      <header>
        <p className="text-xs uppercase tracking-wide text-zinc-500">{s.kind === "talk" ? `📞 ${learner.partner_name}` : "🎙️ Memo"} · {when}</p>
        <h1 className="mt-1 text-xl font-semibold">{s.title}</h1>
        {s.prompt && <p className="mt-1 text-sm italic text-zinc-400">{s.prompt}</p>}
      </header>
      {audio && <audio src={audio} controls className="w-full" />}
      {s.status === "pending" && (
        <>
          <p className="text-sm text-zinc-400">Still reviewing… this page refreshes itself.</p>
          <Refresh every={5000} />
        </>
      )}
      {s.status === "error" && <p className="text-sm text-red-300">Review failed: {s.error}</p>}
      {s.feedback && <FeedbackView fb={s.feedback} transcript={s.transcript as { role: string; message: string }[] | null} lang={learner.language} partner={learner.partner_name} />}
    </div>
  );
}
