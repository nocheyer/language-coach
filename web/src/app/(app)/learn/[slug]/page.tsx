import Link from "next/link";
import { notFound } from "next/navigation";
import { marked } from "marked";
import { ChevronLeft } from "lucide-react";
import { LESSONS } from "@/content/lessons";
import { strings } from "@/lib/i18n";
import { currentLearner } from "@/lib/learner";

export const dynamic = "force-dynamic";

export default async function ModulePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const learner = await currentLearner();
  const m = (LESSONS[learner.language] ?? []).find((x) => x.slug === slug);
  if (!m) notFound();
  // Lesson links point at sibling .md files; send them to the in-app pages. The markdown is our own content.
  const md = m.md.replace(/\]\((\d\d-[\w-]+)\.md\)/g, "](/learn/$1)");
  const html = marked.parse(md, { async: false }) as string;
  return (
    <div className="space-y-4 pt-5">
      <Link href="/learn" className="inline-flex items-center gap-1 text-sm text-zinc-400"><ChevronLeft size={16} /> {strings(learner.language).learnTitle}</Link>
      <article className="prose-lesson" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
