// Call scenes per language, from the language pack. Shared by the Talk screen (client) and the talk API routes: no
// server imports here.
import { fill, pack, type Lang } from "@/lib/i18n";
import type { Scenario } from "@/lib/pack-types";

export type { Scenario };

/** The pack's scenes with the learner's and the partner's names filled in. */
export function scenariosFor(lang: Lang, name: string, partner: string): Scenario[] {
  return pack(lang).scenarios.map((s) => ({
    ...s,
    brief: fill(s.brief, { name, partner }),
    opening: fill(s.opening, { name, partner }),
  }));
}
