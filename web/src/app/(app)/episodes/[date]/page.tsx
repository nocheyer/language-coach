import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import EpisodeView from "@/components/EpisodeView";
import { strings } from "@/lib/i18n";
import { currentLearner } from "@/lib/learner";
import { episodeOn } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function EpisodePage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) notFound();
  const learner = await currentLearner();
  const ep = await episodeOn(learner.id, date);
  if (!ep) notFound();
  return (
    <div className="space-y-4 pt-5">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-zinc-400"><ChevronLeft size={16} /> {strings(learner.language).tabs.today}</Link>
      <EpisodeView ep={ep} learner={learner} />
    </div>
  );
}
