import TabBar from "@/components/TabBar";
import { currentLearner } from "@/lib/learner";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const learner = await currentLearner();
  return (
    <>
      <main className="mx-auto w-full max-w-lg px-4 pt-safe pb-28">{children}</main>
      <TabBar lang={learner.language} />
    </>
  );
}
