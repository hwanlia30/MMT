# VirtuosoConnect

Expert critique and masterclasses for Korean music university entrance exam
preparation (음대 입시). It follows the **pilot PRD (Dec 20)** in the VirtuosoConnect
Workspace doc. Built so far:

1. **Accounts**: Supabase login with student, teacher (`instructor`) and admin roles.
   Each person edits their own profile at `/account`. Signed out, the front page is the
   sign-in page (logo in `public/logo.svg`); every other page except `/privacy` needs an
   account. A free account can look at every portfolio.
2. **Video library** (`/library`): teachers upload their own performances with chapters
   and a "how you shape it" note; an admin publishes or rejects each one. Anyone can
   browse; signing in is needed to watch.
3. **Musicians** (`/teachers`, the "Musicians" tab): teachers listed by instrument, each
   with a portfolio of performances, a sample critique, background and average rating.
4. **Requests** (`/critiques/new`): a critique goes to one teacher (or "any available")
   for 1 token. There is no free trial. Composer, piece and movement are typed freely;
   the composer box suggests names and offers "Did you mean …?" for misspellings
   (`src/lib/composers.ts`). Every request has a goal and a required "what should the
   teacher focus on" note.
5. **Anonymous by default**: the teacher sees a student code (`S-XXXXXX`), instrument,
   piece, goal and request, never the student's name or account.
6. **Critique Studio** at `/critiques/<request id>/studio`: segments on the video, tags,
   comments, demo clips, summary, deliver. Active studio time is measured.
7. **Compare view** at `/submissions/<id>`: each teacher's critique side by side, the
   student's video looping the chosen segment with the teacher's demo beside it.
8. **Rating and "Keep learning with one teacher"**: the student rates each critique once,
   then says whether they want to keep that teacher. Keeping them uses 3 tokens and
   records a **match** (the teacher then sees the student's name and email; the admin
   arranges lessons and payment by hand). "Not for me" is recorded too; trying another
   teacher is a new critique and uses a token again.
9. **Reports & safety**: anyone signed in can report a teacher, student, critique or
   library video. The admin records an outcome (no action, warning, content removed,
   account suspended) and can mark it escalated; suspended accounts can't request or
   critique.
10. **Admin console** (`/admin`): assign requests, review library videos, resolve reports,
    change roles, grant credits, suspend, see matches and the admin log.

Not in the pilot (by hand or later): payments, teacher verification, Etude / Sonata /
Concerto tiers, email notifications.

## Preview the landing page locally

From the MMT folder, use Node.js LTS and run:

```sh
npm ci
npm run dev
```

Open the local URL printed by Next.js (usually http://localhost:3000).
Without Supabase settings, the development server shows the landing page.
With Supabase configured, use a signed-out browser to see the same page.
Sign-in, registration and saved data require the setup below.

To update an existing clone, stop the server, check that you are on the
repository's default branch, run `git pull --ff-only`, then rerun the commands above.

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

   Open <http://localhost:3000> and create an account.

**Connecting an online Supabase project from the command line** (instead of step 2):

```bash
npx supabase login                       # opens the browser once
npx supabase link --project-ref <ref>    # <ref> is in the dashboard URL; asks for the database password
npx supabase db push --include-seed      # creates every table, function, bucket and policy, then loads seed.sql
npm run check:supabase -- you@example.com 'your-password'   # checks reads and writes work
```

Check row level security with `supabase/snippets/check_rls.sql` (every row should say
`true`) and make yourself admin with `supabase/snippets/make_admin.sql`, both pasted into
the dashboard's *SQL Editor*. The database password is only typed into `supabase link`;
never put it, or the secret key, in a committed file.

**Or run Supabase on your own computer** (needs [Docker](https://www.docker.com)):

```bash
# supabase/config.jsonc is in the repo (uploads up to 2 GiB)
npx supabase start           # prints the local URL and publishable key for .env.local
npx supabase db reset        # applies every migration and seed.sql
```

The local dashboard is at <http://127.0.0.1:54323> and sign-up emails land in the
local mail viewer at <http://127.0.0.1:54324>.

### Running the pilot

**Make yourself the admin (once).** Sign up in the app, then run this in the Supabase
*SQL Editor* (local Studio: <http://127.0.0.1:54323> → SQL Editor) with your email. It is
also in `supabase/snippets/make_admin.sql`:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where lower(email) = lower('you@example.com'))
returning id, role, display_name;
```

One row back means it worked. Sign out and in again to see the **Admin** tab.

Everything else happens on the **Admin** page (`/admin`):

- **People:** switch someone to *Teacher*, add (or remove, with a negative number)
  critique credits, or **suspend** an account.
- **Teachers must list their instruments** on `/account` before they appear on
  `/teachers` or can be picked for a request of that instrument.
- **Open requests:** learner-plan requests sent to "any available teacher" wait here;
  pick a teacher and press *Assign*.
- **Library:** publish or reject (with a note) each video a teacher uploads.
- **Reports:** record an outcome. *Content removed* on a library video hides it;
  *Account suspended* suspends the reported person.
- **Matches:** every "continue with this teacher" (in-app chat or outside the app), with
  both people's emails.
- **Under 18:** students who said they are under 18 are marked; you can change the mark.
- **Verification:** approve (after checking identity; only the date is kept) or reject
  (with a reason) teachers' requests, remove badges, and edit the list of well-known
  orchestras. Proof documents are deleted once you decide.
- **Admin log:** credit grants, role changes, assignments, library reviews, reports and
  verification decisions.

**Limiting access to invited people:** in Supabase, *Authentication → Sign In / Providers*,
turn off "Allow new users to sign up", then invite each tester from
*Authentication → Users → Invite user*.

### Optional settings (`.env.local`)

Everything works without these; each one turns a feature on.

| Key | What it does | Where to get it |
| --- | --- | --- |
| `SUPABASE_SECRET_KEY` | Server-only. Stores each machine translation once, looks up email addresses for notifications, and runs the scheduled jobs. Never put it in a `NEXT_PUBLIC_` variable. | Local: `npx supabase status` → *Secret*. Hosted: *Project Settings → API Keys → Secret keys*. |
| `DEEPL_API_KEY` | Translates critique comments, summaries and teacher profiles into the reader's language (Korean or English), with a "Show original" button. | Sign up for **DeepL API Free** at <https://www.deepl.com/pro-api>, then *Account → API Keys*. Free keys end in `:fx`. |
| `CRON_SECRET` | Protects `/api/cron`, the hourly jobs: missed-deadline refunds, due-soon emails and badge reminders. | Any long random text. Locally run `npm run cron`, or press *Run scheduled jobs now* on the admin page. When hosted, call `/api/cron` hourly with `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this itself). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Where emails are sent from when hosted. | The same SMTP provider you set up for Supabase Auth. Locally nothing is needed: emails land in <http://127.0.0.1:54324>. |
| `SITE_URL` | The address used in email links. | Your domain, e.g. `https://virtuosoconnect.kr`. |
| `NEXT_PUBLIC_TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY` | Students buy token packs (₩10,000 / ₩30,000 / ₩50,000, set in `src/lib/tokens.ts`) on `/tokens` with the Toss Payments widget. The server checks the amount against the order, confirms each payment with Toss using the secret key, then adds the tokens once per payment. Test keys (`test_…`) move no real money and show a "Test mode" banner. Without keys, admins still grant tokens by hand. | <https://developers.tosspayments.com> → sign in → *내 개발정보* (API keys) → **결제위젯 연동 키** (widget keys): client key `test_gck_…`, secret key `test_gsk_…`. The secret key is server-only. |
| `EXCHANGE_RATES_URL` | Where daily exchange rates come from (for "≈ $21 (charged as ₩29,000)"). | Optional: the default, open.er-api.com, needs no key. |

Interface text lives in `src/lib/i18n/ko.ts` (English → Korean). `npm run i18n:check`
lists any `t("…")` string that has no Korean yet.

### Video upload size limit

Supabase's **free plan caps each uploaded file at 50 MB**, which is roughly one minute of
phone video. Uploads up to 2 GB need the **Pro plan**: then raise the limit under
*Storage → Settings → Upload file size limit*. The free plan is fine for testing with
short clips. The same cap applies to videos sent in chat (up to 15 minutes and 500 MB on Pro).

## How the code is organized

| Path | What it does |
|---|---|
| `supabase/migrations/` | Database schema: tables, security rules, sign-up trigger |
| `supabase/seed.sql` | Sample data: real repertoire plus one **placeholder** exam requirement |
| `src/proxy.ts`, `src/lib/supabase/` | Connects to Supabase and keeps the login session fresh |
| `src/app/login/` | Sign in / sign up forms and their server actions |
| `src/app/auth/confirm/` | Where the sign-up confirmation email link lands |
| `src/app/repertoire/` | The repertoire browser (filters are in the URL, so results are shareable) |
| `src/app/critiques/` | Student "My submissions" / teacher queue and matches, and the request form (`new/`) |
| `src/app/submissions/[id]/` | Student compare view: critiques side by side, rating, "Continue with this teacher" |
| `src/app/library/` | Video library: browse, watch with chapters (`[id]/`), upload (`new/`), "My uploads" (`mine/`) |
| `src/app/teachers/` | Public teacher list and profile pages |
| `src/app/account/` | Edit your own profile (teachers: instruments, background, sample critique) |
| `src/app/admin/` | Pilot console: requests, library review, reports, people, matches, log |
| `src/components/ReportButton.tsx`, `src/lib/report.ts` | "Report" button and its server action |
| `src/app/critiques/[id]/studio/` | The instructor Studio: `page.tsx` loads the request and private video links, `Studio.tsx` holds the draft, keyboard, auto-save and studio time, `Timeline.tsx` and `SegmentEditor.tsx` are its parts, `time/route.ts` receives studio time |
| `src/app/privacy/` | Draft privacy notice (replace with reviewed text, then bump `PRIVACY_VERSION`) |
| `src/components/VideoPlayer.tsx` | Shared video player: speed, ±5 s, frame step, loop a range; controlled through a ref |
| `src/lib/segments.ts` | What a segment is (times in ms, tag, comment, demo), limits, colours, time formatting |
| `src/lib/upload.ts` | Resumable video upload (tus): survives dropped connections and page reloads |
| `src/lib/critiques.ts` | Shared settings: focus tags, size limits, status labels, date formatting |
| `src/lib/requests.ts` | How the list pages load a request, and how a teacher's anonymous view is labelled |
| `src/lib/library.ts`, `src/lib/teachers.ts`, `src/lib/pieces.ts` | Loading library videos, teachers with ratings, and piece options |

## How a critique request works

1. The student picks **free trial** or **learner plan**, then instrument, piece (or types
   it in if it isn't listed), movement, goal (audition, festival, competition, general),
   the required "what should the teacher focus on" note (≤ 500 characters), 1–3 focus
   tags, optional school and date, and the teacher(s): 2–3 for a trial, one or "any
   available" for a plan. "Send anonymously" is on by default.
2. The files upload **directly from the browser to Supabase Storage** under a random file
   name (so the path reveals nothing about the student). The video goes in 6 MB chunks, so
   a dropped connection or a page reload continues where it stopped.
3. The database function `submit_critique_request()` checks everything in one step (an
   active student, files they uploaded, each teacher teaches that instrument, one active
   trial at a time, a credit for a plan request), then saves the **submission** and one
   **request per teacher**, each with its own student code.
4. A chosen teacher is assigned immediately; otherwise the request waits for the admin.
   On assignment the deadline is set to **5 business days** later (Korean time; weekends
   skipped, public holidays not yet).
5. Until the teacher starts, the student can **withdraw** that request (a plan credit
   comes back).
6. Teachers read their queue through `instructor_requests()`, which returns only the
   student code, piece, goal and request (plus the name if the student turned anonymity
   off). Teachers can't read submissions or student profiles directly.

Credits are an append-only **ledger**: grants are positive rows, spending is negative, and
the balance is the sum. Nothing is edited or deleted, so every credit can be traced.

**Known limits:** the video length comes from the student's browser and isn't re-checked on
the server; files from abandoned uploads are not cleaned up; there is no transcoding to a
smaller playback copy; deadlines ignore public holidays; no email notifications yet; phone
video metadata (location, device) is not stripped and faces are not blurred, so "anonymous"
hides the account, not what is visible in the video.

## The Critique Studio

Instructors open a request from their queue (**Open in Studio**). Desktop only.

| Action | How |
|---|---|
| Mark a passage | Press **I** at its start and **O** at its end (the video keeps playing), or drag across the timeline |
| Point marker | **M** |
| Play / pause, ±5 s, ±1 frame | **Space**, **← →**, **, .** |
| Adjust the selected segment | Drag its edges, **Alt/Shift + ← →** (±0.1 s), or the buttons in the editor |
| Comment | Select a segment, pick a focus tag, write the comment, optionally upload a demo clip (≤ 2 min) |
| Compare | **Play both** (student + demo together) or **Student, then demo** |
| Top priorities | ★ up to 3 segments |
| Deliver | Write the summary (≥ 100 characters) and **Submit**; needs ≥ 3 segments, each tagged and commented |

The draft **auto-saves** 1.5 s after each change (and keeps a copy in the browser, so a
closed tab or lost connection doesn't lose work). Delivered critiques are locked.

**Studio time** counts each second the tab is visible and the instructor is active
(typing, clicking or playing the video); it's stored in `critiques.studio_seconds`. To see it:

```sql
select p.display_name, round(c.studio_seconds / 60.0, 1) as minutes,
       (select count(*) from public.segments s where s.critique_id = c.id) as segments
from public.critiques c join public.profiles p on p.id = c.instructor_id
where c.status = 'delivered' order by c.delivered_at;
```

### The student's compare view

`/submissions/<id>` shows every delivered critique as a card. Picking a segment loops that
passage in the student's video, with the teacher's demo clip beside it. Each card has
the summary, top priorities, a one-time 1–5 star rating (`rate_critique()`), **Continue
with this teacher** (`continue_with_teacher()`, which records a match) and **Report**.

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
- Students see only their own submissions, credits and files. A teacher sees an assigned
  request only through `instructor_requests()` (student code, not name, unless the
  student chose otherwise) and can open its video and score only while assigned.
  After a "continue with this teacher" match, both sides see each other's name and email.
- Teacher profiles (instruments, background, sample critique, ratings) and published
  library videos are public; library files need a sign-in. Pending or rejected videos are
  visible only to their teacher and admins.
- Reports can only be filed as yourself and only resolved by an admin. Suspended accounts
  can't send requests, open the Studio or upload.
- A critique draft is visible only to its instructor; the student sees it (with its demo
  clips) once it is delivered. Segments and critiques change only through the Studio
  functions, and not at all after delivery.
- Nobody can create or change a request or credit balance directly: requests come only
  from `submit_critique_request()`, and assigning, role changes, credit grants, suspensions, library review
  and report outcomes are admin-only (checked in the database, not just hidden in the page).
