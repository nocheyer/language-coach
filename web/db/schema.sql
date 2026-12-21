-- Language Coach database (Postgres, built for Neon). Run once with `npm run db:setup` (from web/), or paste this file
-- into the Neon SQL editor. Safe to run again: it only creates what is missing.
-- Every table is keyed by learner, and every query in the app is scoped to the logged-in learner.
-- Field names: target = text in the language being learned; native = the same thing in the learner's own language.

create table if not exists learners (
  id text primary key,                       -- lowercase login id, e.g. "sam"
  name text not null,                        -- shown in the app and used by the partner
  language text not null,                    -- language pack code in ../languages, e.g. "fr"
  native_language text not null default 'English',
  level text not null default 'A2',          -- starting level; the latest measured level lives in kv ('level')
  password_hash text not null,               -- pbkdf2$<iterations>$<salt>$<hash>, never the password itself
  partner_name text not null,
  agent_id text,                             -- the learner's ElevenLabs conversational agent
  program_start date not null default current_date,  -- week 1 of the plan
  profile text not null default '',          -- who they are, for scenes, prompts and reviews
  created_at timestamptz not null default now()
);

-- Login security. Added with alter so running this file again also upgrades an existing database.
alter table learners add column if not exists failed_logins int not null default 0;     -- wrong passwords in a row
alter table learners add column if not exists locked_until timestamptz;                -- no logins before this time
alter table learners add column if not exists session_version int not null default 1;  -- bump it to end every session

create table if not exists cards (
  learner text not null references learners(id) on delete cascade,
  id text not null,                          -- c0001, c0002...
  target text not null,
  native text not null,
  note text not null default '',
  register text not null default 'neutral',  -- neutral | familiar | slang | vulgar
  tags text[] not null default '{}',
  source text not null default '',
  added date,
  step int not null default 0,               -- index into the review steps (0, 1, 3, 7, 14, 30, 60, 120 days)
  due date not null default current_date,
  reviews int not null default 0,
  misses int not null default 0,
  last date,
  audio_url text,                            -- private Blob pathname, streamed through /api/media
  updated_at timestamptz not null default now(),
  primary key (learner, id)
);

create table if not exists episodes (
  learner text not null references learners(id) on delete cascade,
  date date not null,
  title text not null,
  level text,
  scene text,
  module text,
  script jsonb not null,
  audio_url text,
  duration_s int,
  drilled text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (learner, date)
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  learner text not null references learners(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null,                        -- memo | talk | drill | listen | ask
  title text,
  prompt text,
  audio_url text,
  conversation_id text unique,               -- ElevenLabs conversation, for calls
  duration_s int,
  status text not null default 'pending',    -- pending | done | error
  transcript jsonb,
  feedback jsonb,
  error text
);
create index if not exists sessions_learner_created on sessions (learner, created_at desc);

create table if not exists kv (
  learner text not null references learners(id) on delete cascade,
  k text not null,
  v jsonb,
  updated_at timestamptz not null default now(),
  primary key (learner, k)
);
