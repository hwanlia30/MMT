# VirtuosoConnect

Expert critique and masterclasses for Korean music university entrance exam
preparation (음대 입시). It follows **PRD v2**, whose MVP is the Critique Studio (E1).
Built so far:

1. **Accounts**: Supabase login with student, instructor and admin roles.
2. **Repertoire data**: pieces, movements and exam requirements, used by the upload
   form (the `/repertoire` browser belongs to the later library, E8).
3. **Upload & request (US-1.2, US-1.3)**: a student uploads a performance (resumable,
   up to 15 min / 2 GB), picks an instructor or "any available", and spends 1 credit.
   Instructors see a queue sorted by deadline (5 business days).
4. **Pilot console (part of US-1.7)** at `/admin`: assign requests, change roles, grant credits.
5. **Critique Studio (US-1.4, US-1.5)** at `/critiques/<request id>/studio`: the instructor
   marks segments on the student's video, tags and comments each one, attaches demo clips,
   writes a summary and delivers. Active studio time is measured for the pilot goal.
6. **Privacy consent**: students accept the (draft) notice at `/privacy` before their first upload.

Next: the student viewer (US-1.6) with rating, a set-password page for invited testers, and
deployment.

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

### Running the pilot

**Make yourself the admin (once).** Sign up in the app, then run this in the Supabase
*SQL Editor* with your email:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Everything else happens on the **Admin** page (`/admin`):

- **People:** switch someone to *Instructor*, and add (or remove, with a negative
  number) critique credits for students.
- **Open requests:** requests sent to "any available instructor" wait here, highlighted;
  pick an instructor and press *Assign*. Requests that haven't been started can be
  reassigned.

**Limiting access to invited people:** in Supabase, *Authentication → Sign In / Providers*,
turn off "Allow new users to sign up", then invite each tester from
*Authentication → Users → Invite user*.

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
| `src/app/critiques/` | Student "My submissions" / instructor "Critique queue", and the submission form (`new/`) |
| `src/app/admin/` | Pilot console: assign requests, change roles, grant credits |
| `src/app/critiques/[id]/studio/` | The instructor Studio: `page.tsx` loads the request and private video links, `Studio.tsx` holds the draft, keyboard, auto-save and studio time, `Timeline.tsx` and `SegmentEditor.tsx` are its parts, `time/route.ts` receives studio time |
| `src/app/privacy/` | Draft privacy notice (replace with reviewed text, then bump `PRIVACY_VERSION`) |
| `src/components/VideoPlayer.tsx` | Shared video player: speed, ±5 s, frame step, loop a range; controlled through a ref |
| `src/lib/segments.ts` | What a segment is (times in ms, tag, comment, demo), limits, colours, time formatting |
| `src/lib/upload.ts` | Resumable video upload (tus): survives dropped connections and page reloads |
| `src/lib/critiques.ts` | Shared settings: focus tags, size limits, status labels, date formatting |
| `src/lib/requests.ts` | How the list pages load a request (piece, student, instructor, deadline) |

## How a critique request works

1. The student picks instrument, piece (or types it in if it isn't listed), movement,
   target school(s), audition date, 1–3 focus tags, an optional question, and an
   instructor or "any available instructor". The video can be up to 15 minutes; the score
   PDF is optional.
2. The files upload **directly from the browser to Supabase Storage** into a private folder
   named after the student. The video goes in 6 MB chunks, so a dropped connection or a
   page reload continues where it stopped instead of restarting.
3. The database function `submit_critique_request()` checks everything in one step (the
   user is a student, the files are in *their* folder, they have a credit, the instructor
   exists), then saves the **submission**, creates the **request** and spends **1 credit**
   together.
4. A chosen instructor is assigned immediately; otherwise the request waits for the admin.
   On assignment the deadline is set to **5 business days** later (Korean time; weekends
   skipped, public holidays not yet).
5. Until the instructor starts, the student can **withdraw**: the credit comes back and the
   files are deleted.

Credits are an append-only **ledger**: grants are positive rows, spending is negative, and
the balance is the sum. Nothing is edited or deleted, so every credit can be traced.

**Known limits:** the video length comes from the student's browser and isn't re-checked on
the server; files from abandoned uploads are not cleaned up; there is no transcoding to a
smaller playback copy; deadlines ignore public holidays; no email notifications yet.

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

### For the student viewer (next)

- Read `critiques` (summary, `top_priority_ids`, rating columns are ready) and `segments`
  for the request; students can only read them once `status = 'delivered'`.
- Convert rows with `fromRow()` from `src/lib/segments.ts`, and use `formatRange()`,
  `TAG_COLORS` and `focusLabel()` for display.
- Play the student video with `<VideoPlayer>` and pass `loop={{ inMs, outMs }}` for the
  selected segment; demo clips are in the private `demos` bucket (create signed URLs, as
  `studio/page.tsx` does).
- Rating: the `critiques.rating`, `rating_comment`, `rated_at` columns exist; add a database
  function that lets the request's student set them once, and moves the request to `rated`.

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
- Students see only their own submissions, credits and files. An instructor sees a
  request, the student's name, and can open the video and score, only while it is assigned
  to them. Signed-in users can see the list of instructors' names.
- A critique draft is visible only to its instructor; the student sees it (with its demo
  clips) once it is delivered. Segments and critiques change only through the Studio
  functions, and not at all after delivery.
- Nobody can create or change a request or credit balance directly: requests come only
  from `submit_critique_request()`, and assigning, role changes and credit grants are
  admin-only (checked in the database, not just hidden in the page).
