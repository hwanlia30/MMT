-- Languages and currency (Dec 27 interviews).

-- Where the person lives, for showing prices in their currency. Set from the
-- browser on the first visit and changeable in My account. Charging stays in won.
alter table public.profiles
  add column country text check (country ~ '^[A-Z]{2}$');
grant update (country) on public.profiles to authenticated;

-- Machine translations (DeepL) of critique comments, summaries and teacher
-- profile text, so each text is translated once per language. Keyed by a
-- hash of the target language and the exact source text.
--
-- Only the server writes and reads this table, with the Supabase secret key
-- (SUPABASE_SECRET_KEY in .env.local): there are no policies, so signed-in
-- users can neither read nor plant translations.
create table public.translations (
  hash         text primary key check (hash ~ '^[0-9a-f]{64}$'),
  source_lang  text not null,
  target_lang  text not null check (target_lang in ('ko', 'en')),
  translated   text not null,
  created_at   timestamptz not null default now()
);
alter table public.translations enable row level security;
revoke all on public.translations from anon, authenticated;
