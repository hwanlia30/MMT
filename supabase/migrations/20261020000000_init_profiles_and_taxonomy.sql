-- VirtuosoConnect: user roles + repertoire taxonomy (MVP steps 1 & 2)
--
-- Taxonomy model: a few core entities (instrument, composer, piece, movement)
-- plus free-form tags, instead of one fixed tree. Exam requirements
-- (Ipsi-gok) are their own table because they belong to a university's
-- audition for a given year, not to the piece itself.

-- ---------------------------------------------------------------------------
-- Users & roles
-- ---------------------------------------------------------------------------

create type public.user_role as enum ('student', 'instructor', 'admin');

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  role         public.user_role not null default 'student',
  display_name text,
  created_at   timestamptz not null default now()
);

-- Create a profile automatically when someone signs up. The sign-up form may
-- request 'student' or 'instructor'; anything else (including 'admin') falls
-- back to 'student'. Admins are promoted manually in the database.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, display_name)
  values (
    new.id,
    case new.raw_user_meta_data ->> 'role'
      when 'instructor' then 'instructor'::public.user_role
      else 'student'::public.user_role
    end,
    new.raw_user_meta_data ->> 'display_name'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- ---------------------------------------------------------------------------
-- Taxonomy: core entities
-- ---------------------------------------------------------------------------

create type public.music_period as enum (
  'baroque', 'classical', 'romantic', 'twentieth_century', 'contemporary'
);

create table public.instruments (
  id      smallint generated always as identity primary key,
  slug    text not null unique,
  name    text not null,
  name_ko text not null
);

create table public.composers (
  id         bigint generated always as identity primary key,
  name       text not null unique,
  name_ko    text,
  period     public.music_period not null,
  birth_year smallint,
  death_year smallint
);

create table public.pieces (
  id             bigint generated always as identity primary key,
  composer_id    bigint not null references public.composers (id),
  instrument_id  smallint not null references public.instruments (id),
  title          text not null,
  title_ko       text,
  catalog_number text,            -- e.g. 'Op. 26', 'K. 216', 'BWV 1004'
  key            text,            -- e.g. 'G minor'
  unique (composer_id, instrument_id, title)
);

create table public.movements (
  id       bigint generated always as identity primary key,
  piece_id bigint not null references public.pieces (id) on delete cascade,
  number   smallint not null check (number > 0),
  title    text not null,
  unique (piece_id, number),
  unique (id, piece_id)           -- lets other tables check movement ⊂ piece
);

-- ---------------------------------------------------------------------------
-- Taxonomy: tags (facets that cut across the core entities)
-- ---------------------------------------------------------------------------

create type public.tag_type as enum ('technique', 'difficulty', 'style');

create table public.tags (
  id      bigint generated always as identity primary key,
  type    public.tag_type not null,
  name    text not null,
  name_ko text,
  unique (type, name)
);

create table public.piece_tags (
  piece_id bigint not null references public.pieces (id) on delete cascade,
  tag_id   bigint not null references public.tags (id) on delete cascade,
  primary key (piece_id, tag_id)
);

-- ---------------------------------------------------------------------------
-- Exam requirements (Ipsi-gok)
-- ---------------------------------------------------------------------------

create table public.universities (
  id      bigint generated always as identity primary key,
  name    text not null unique,
  name_ko text
);

-- One row per audition: University × Department × Year × Instrument.
create table public.exam_requirements (
  id            bigint generated always as identity primary key,
  university_id bigint not null references public.universities (id),
  department    text not null,
  year          smallint not null check (year between 2000 and 2100),
  instrument_id smallint not null references public.instruments (id),
  notes         text,
  source_url    text,             -- link to the official admissions guide (모집요강)
  unique (university_id, department, year, instrument_id)
);

-- The pieces an audition asks for. Rows that share a choice_group are
-- alternatives ("play ONE of the following"); a null choice_group is required.
-- An excerpt is a bar range on a piece or movement, not a taxonomy level.
create table public.exam_required_pieces (
  id             bigint generated always as identity primary key,
  requirement_id bigint not null references public.exam_requirements (id) on delete cascade,
  piece_id       bigint not null references public.pieces (id),
  movement_id    bigint,
  choice_group   smallint,
  bars_from      smallint check (bars_from > 0),
  bars_to        smallint,
  notes          text,
  foreign key (movement_id, piece_id) references public.movements (id, piece_id),
  check (bars_to is null or (bars_from is not null and bars_to >= bars_from))
);

create index on public.pieces (composer_id);
create index on public.pieces (instrument_id);
create index on public.piece_tags (tag_id);
create index on public.exam_required_pieces (requirement_id);
create index on public.exam_required_pieces (piece_id);

-- ---------------------------------------------------------------------------
-- Convenience view for the repertoire browser
-- ---------------------------------------------------------------------------

create view public.piece_catalog
with (security_invoker = true)
as
select
  p.id,
  p.title,
  p.title_ko,
  p.catalog_number,
  p.key,
  i.slug    as instrument,
  i.name    as instrument_name,
  c.id      as composer_id,
  c.name    as composer_name,
  c.name_ko as composer_name_ko,
  c.period,
  coalesce(
    (select array_agg(t.id order by t.id)
       from public.piece_tags pt join public.tags t on t.id = pt.tag_id
      where pt.piece_id = p.id),
    '{}'
  ) as tag_ids,
  coalesce(
    (select array_agg(t.name order by t.type, t.name)
       from public.piece_tags pt join public.tags t on t.id = pt.tag_id
      where pt.piece_id = p.id),
    '{}'
  ) as tag_names
from public.pieces p
join public.composers c on c.id = p.composer_id
join public.instruments i on i.id = p.instrument_id;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

create policy "Users read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));

create policy "Users update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid()));

-- Users may change their display name but never their own role.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Taxonomy is public to read (including logged-out visitors on the free tier)
-- and only admins may edit it.
do $$
declare t text;
begin
  foreach t in array array[
    'instruments', 'composers', 'pieces', 'movements', 'tags', 'piece_tags',
    'universities', 'exam_requirements', 'exam_required_pieces'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Anyone can read" on public.%I for select to anon, authenticated using (true)', t);
    execute format(
      'create policy "Admins can write" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end;
$$;
