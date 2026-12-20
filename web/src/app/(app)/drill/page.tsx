import Drill from "@/components/Drill";
import { currentLearner } from "@/lib/learner";

export default async function DrillPage() {
  const l = await currentLearner();
  return <Drill lang={l.language} partner={l.partner_name} />;
}
