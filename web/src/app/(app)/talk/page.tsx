import TalkClient from "@/components/Talk";
import { currentLearner } from "@/lib/learner";
import { scenariosFor } from "@/lib/scenarios";

export default async function TalkPage() {
  const l = await currentLearner();
  return <TalkClient lang={l.language} partner={l.partner_name} scenarios={scenariosFor(l.language, l.name, l.partner_name)} />;
}
