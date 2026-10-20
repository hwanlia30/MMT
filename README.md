# VirtuosoConnect

Expert critique and masterclasses for Korean music university entrance exam
preparation (음대 입시). This repo currently contains **MVP steps 1 & 2**:

1. **Project skeleton**: Next.js app with Supabase login and two roles (student, instructor).
2. **Repertoire taxonomy**: the database model for pieces and entrance exam
   requirements, sample violin data, and a filterable repertoire browser.

## Getting started

You need [Node.js](https://nodejs.org) (LTS) and a free [Supabase](https://supabase.com) account.

1. **Create a Supabase project** (choose the Seoul region, `ap-northeast-2`).
2. **Create the database tables.** In the Supabase dashboard, open *SQL Editor*, paste the
   contents of `supabase/migrations/20261020000000_init_profiles_and_taxonomy.sql` and run it.
   Then do the same with `supabase/seed.sql` to load the sample repertoire.
3. **Connect the app.** Copy `.env.example` to `.env.local` and fill in the values from
   *Project Settings → API Keys* (the project URL and the **publishable** key).
4. **Set the redirect URL.** In *Authentication → URL Configuration*, set the Site URL to
   `http://localhost:3000` (and later your real domain).
5. **Run it:**

   ```bash
   npm install
   npm run dev
   ```

   Open <http://localhost:3000>, browse **Repertoire**, and create an account.

To make yourself an admin (needed to edit the taxonomy), run in the SQL Editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## How the code is organized

| Path | What it does |
|---|---|
| `supabase/migrations/` | Database schema: tables, security rules, sign-up trigger |
| `supabase/seed.sql` | Sample data: real repertoire plus one **placeholder** exam requirement |
| `src/proxy.ts`, `src/lib/supabase/` | Connects to Supabase and keeps the login session fresh |
| `src/app/login/` | Sign in / sign up forms and their server actions |
| `src/app/auth/confirm/` | Where the sign-up confirmation email link lands |
| `src/app/repertoire/` | The repertoire browser (filters are in the URL, so results are shareable) |

## The taxonomy model

Instead of one fixed tree (Instrument → Period → Composer → Piece → …), the data is a few
core tables plus tags:

- **instruments, composers, pieces, movements**: the core entities. A composer's
  *period* is stored on the composer, so it never has to be entered per piece.
- **tags / piece_tags**: facets that cut across everything (technique, difficulty, style).
  Add a new kind of facet by adding tags, with no schema change.
- **universities, exam_requirements, exam_required_pieces**: the Ipsi-gok. A requirement
  is *University × Department × Year × Instrument*. Each required piece can name a
  movement and a bar range (an excerpt), and rows sharing a `choice_group` are
  "pick one of these" alternatives.

**Adding real exam lists:** the seeded "Sample University (placeholder)" requirement is
made up. Replace it with the real lists from each university's 모집요강 and fill in
`source_url` so every requirement can be traced to its official source.

## Security rules (Row Level Security)

- Anyone, including logged-out visitors, can **read** the taxonomy. Only admins can change it.
- Users can read their own profile and change their display name, but **not their role**.
- Sign-up can request `student` or `instructor`; anything else becomes `student`.
  Admins are only ever set by hand in the database.
