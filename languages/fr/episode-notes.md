# Episode notes: French

Read with `.claude/skills/episode/SKILL.md`. These are the French-specific rules.

- **Spoken French, as French people say it.** Dropped *ne*, *on* for *nous*, *t'es*, *y'a*, *j'sais pas*, questions by
  intonation, fillers (*du coup, en fait, bah, quoi*). Slang that fits the speaker's age and the scene.
- **Register stays believable:** a waiter uses *vous*, friends use *tu*.
- **Good scenes:** a café terrace, an apéro, a taxi, a dinner with French colleagues, a phone call to a restaurant, a
  WhatsApp voice note from a friend, a market, a networking break. Never a classroom, never
  "Bonjour, je m'appelle Pierre, j'ai 25 ans".
- **Dialect:** default is France (Paris). When `brief.dialect` is `quebec`, use the Québécois voices (`adam_qc`,
  `amelie_qc`) and module 09. For `belgium` or `switzerland`, use the regular voices with module 09's words.
- **Error patterns worth modeling** when the brief flags them: *je suis excité* (anglicism), *je habite* (elision),
  passé composé with *être*, noun gender.
- **Vulgar words** can come from other characters only from module 05 on, and are flagged `vulgar` in notes.
