# VirtuosoConnect

Expert critique and masterclasses for Korean music university entrance exam
preparation (음대 입시). This repo currently contains **MVP steps 1–3**:

1. **Project skeleton**: Next.js app with Supabase login and two roles (student, instructor).
2. **Repertoire taxonomy**: the database model for pieces and entrance exam
   requirements, sample violin data, and a filterable repertoire browser.
3. **Critique submission**: students spend credits to upload a performance video
   (resumable, up to 2 GB) and score PDF, and track their requests.

## Getting started

You need [Node.js](https://nodejs.org) (LTS) and a free [Supabase](https://supabase.com) account.

1. **Create a Supabase project** (choose the Seoul region, `ap-northeast-2`).
2. **Create the database tables.** In the Supabase dashboard, open *SQL Editor* and run
   each file in `supabase/migrations/` **in date order**, then `supabase/seed.sql` to load
   the sample repertoire.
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

### Pilot admin tasks (SQL Editor)

There is no admin screen yet, so these are done in the Supabase SQL Editor:

```sql
-- Make yourself an admin (needed to edit the taxonomy)
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');

-- Give a pilot student 3 critique credits
insert into public.credit_ledger (user_id, delta, reason, note)
select id, 3, 'grant', 'pilot' from auth.users where email = 'student@example.com';

-- Assign a submitted request to an instructor (they can then watch the video)
update public.critique_requests
set instructor_id = (select id from auth.users where email = 'teacher@example.com'),
    status = 'in_review'
where id = '<request id>';
```

### Video upload size limit

Supabase's **free plan caps each uploaded file at 50 MB**, which is roughly one minute of
phone video. Uploads up to 2 GB need the **Pro plan**: then raise the limit under
*Storage → Settings → Upload file size limit*. The free plan is fine for testing with
short clips.

## How the code is organized

| Path | What it does |
|---|---|
| `supabase/migrations/` | Database schema: tables, security rules, sign-up trigger |
| `supabase/seed.sql` | Sample data: real repertoire plus one **placeholder** exam requirement |
| `src/proxy.ts`, `src/lib/supabase/` | Connects to Supabase and keeps the login session fresh |
| `src/app/login/` | Sign in / sign up forms and their server actions |
| `src/app/auth/confirm/` | Where the sign-up confirmation email link lands |
| `src/app/repertoire/` | The repertoire browser (filters are in the URL, so results are shareable) |
| `src/app/critiques/` | "My critiques" list and the submission form (`new/`) |
| `src/lib/upload.ts` | Resumable video upload (tus): survives dropped connections and page reloads |
| `src/lib/critiques.ts` | Shared settings: focus areas, size limits, seconds per credit |

## How critique submission works

1. The student picks the piece, movement and up to 3 focus areas, then chooses the video
   and score PDF. The browser reads the video's length and shows the cost
   (1 credit per 8 minutes) before anything is uploaded.
2. The score PDF, then the video, upload **directly from the browser to Supabase Storage**
   into a private folder named after the student. The video goes in 6 MB chunks, so a
   dropped connection or a page reload continues where it stopped instead of restarting.
3. The database function `submit_critique_request()` then checks everything in one step:
   the user is a student, both files exist in *their* folder, the video wasn't already
   submitted, and they have enough credits. It creates the request and deducts the credits
   together, so a student can never be charged without a request being created (or the
   reverse).

Credits are an append-only **ledger**: grants are positive rows, spending is negative, and
the balance is the sum. Nothing is edited or deleted, so every credit can be traced.

**Known limits (planned next):** the video length comes from the student's browser and
isn't yet re-checked on the server; files from abandoned submissions are not cleaned up;
there is no transcoding to a smaller playback copy yet.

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
- Students see only their own requests, credits and uploaded files. An instructor sees a
  request, and can open its video and score, only once it is assigned to them.
- Nobody can create a request or change a credit balance directly; requests only come
  from `submit_critique_request()`, and only admins can grant credits.
