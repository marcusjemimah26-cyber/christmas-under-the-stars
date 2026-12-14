# Christmas Under the Stars: CBGSA, University of Lagos

This is the event website for **Tuesday, 15 December 2026**. It has three features:

* **I'll Be There!** (`/ill-be-there`): attendees put their photo into the official frame and download a 1080 × 1920 graphic. Everything happens on their own device. Photos are never uploaded or stored.
* **Get Your Raffle Tickets** (`/raffle`): attendees type their full name (no code needed). The server checks it against your list of verified payments and gives them exactly the number of tickets they paid for (CUS-001, CUS-002, …). Each ticket has a QR code. They can download the tickets as PNG images or as one PDF.
* **Winners** (`/winners`): a public page that updates by itself during the draw. Winners appear about 8 seconds after being drawn, so phones don't spoil the reveal on the projector. Attendees' own tickets are highlighted if they win.
* **Admin** (`/admin`) and **Live Draw** (`/admin/draw`): a password-protected dashboard and a projector-ready raffle draw.

Built with React (Vite), Supabase (Postgres, Auth and Row Level Security) and Vercel.

---

## How it works

| Part | How it works |
|---|---|
| Photo frame | The frame is drawn on an HTML canvas, so it looks the same for everyone. The photo is loaded locally. Attendees drag or pinch to adjust it, and the browser exports a JPEG. Nothing is sent to the server. |
| Ticket allocation | Handled by the Postgres function `claim_tickets(name, code)`, which runs on Supabase, not in the browser. It locks the attendee's record and creates only the missing tickets (tickets purchased minus tickets already generated). It takes numbers from a single counter that is also locked. Running it again only returns the same tickets, so refreshing, double-tapping or using two phones can never create extra tickets. |
| Name and code matching | Names ignore capital letters, extra spaces, punctuation and word order ("okafor adaeze" matches "Adaeze Okafor"). Codes ignore capital letters and dashes, and the `CBG-` prefix is optional. Repeated failed attempts are blocked for 15 minutes. |
| Security | Public visitors cannot read any table. The only thing they can call is `claim_tickets`. Admin pages and functions require a Supabase Auth user who is listed in `public.admins`. |
| Live draw | The function `draw_winner()` uses a cryptographically secure random number to pick one ticket that has not already won. Winning tickets become ineligible. The same person's other tickets stay in the draw. Every draw is saved in `winners`. The rolling animation is only for show. |

**Database tables:** `attendees` (full name, unique code, tickets purchased), `tickets` (unique ticket number, owner), `winners`, `admins`, `raffle_counter`, `claim_attempts` (for rate limiting). The view `attendee_overview` adds "tickets generated" and the list of ticket numbers.

---

## Setup (about 15 minutes)

You need free accounts on **Supabase** (supabase.com), **GitHub** (github.com) and **Vercel** (vercel.com).

### 1. Create the Supabase project
1. In Supabase, click **New project**. Pick a region close to Nigeria, such as *West EU* or *Frankfurt*, and save the database password somewhere safe.
2. Open **SQL Editor**, click **New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. You should see "Success".

### 2. Create your admin login
1. Go to **Authentication**, then **Users**, then **Add user**, then **Create new user**. Enter an email address and a strong password, and tick **Auto Confirm User**.
2. In the **SQL Editor**, open [`supabase/make-admin.sql`](supabase/make-admin.sql), replace the example email with yours and click **Run**.
3. Recommended: go to **Authentication**, then **Sign In / Providers**, and turn **off** "Allow new users to sign up". (Even if it stays on, people who sign up get no access. Turning it off is simply tidier.)

To add more organisers, repeat steps 1 and 2.

### 3. Get your two keys
Go to **Project Settings**, then **API** (or click the **Connect** button). Copy these two values:
* **Project URL**, which looks like `https://abcd1234.supabase.co`
* The **anon / public** key, or the **publishable** key (`sb_publishable_…`)

⚠️ Never use the `service_role` or **secret** key in this website.

### 4. Deploy on Vercel
1. Upload this folder to a new GitHub repository.
2. In Vercel, click **Add New…**, then **Project**, and import that repository. Vercel detects **Vite** automatically.
3. Under **Environment Variables**, add these two:
   * `VITE_SUPABASE_URL` = your Project URL
   * `VITE_SUPABASE_ANON_KEY` = your anon or publishable key
4. Click **Deploy**. Your site will be live at `https://your-project.vercel.app`. You can add your own domain in Vercel.

If you change the environment variables later, go to **Deployments**, then **Redeploy**, so the change takes effect.

### 5. Run it locally (optional)
```bash
npm install
cp .env.example .env.local   # then fill in the two values
npm run dev
```

---

## Using it

1. **Import payments.** Go to `/admin`, then **Import Excel/CSV**. Upload a `.xlsx` or `.csv` file with a name column and a number-of-tickets column. An attendee-code column is optional. If you leave it out, secure codes such as `CBG-7K4M9P` are created for you. The importer finds the columns automatically, and you can change its choice. Rows with the same name in one file are combined. Importing a newer file again updates ticket counts instead of creating duplicates.
2. **Send codes.** Click the 💬 button next to an attendee to copy a ready-made message or open it in WhatsApp. **Export, then Attendees (CSV)** gives you every name and code.
3. **Attendees collect tickets** at `/raffle`. For someone without a phone, click the 🎟 button in the dashboard to generate and print their tickets.
4. **Rehearse the draw**, then use **Danger zone, then Reset winners**. If you tested with fake attendees, use **Delete all data** so numbering restarts at CUS-001.
5. **On the night**, open `/admin/draw` on the laptop connected to the projector and press **Full screen**. Optionally type the prize, then press **DRAW WINNER** or the Space bar.

### Customising
* Event details (start time for the countdown, venue, hashtag, logo) are all in `src/config.js`.
* The CBGSA logo is `public/cbgsa-logo.jpg`. Replace that file to change it.
* If your Supabase database was set up before the Winners page and name-only tickets were added, run `supabase/update-14-dec.sql` once in the SQL Editor.
* Names must be unique: two attendees with the identical name can't collect tickets by name. The dashboard warns you, so add a middle name, or generate their tickets with the 🎟 button.
* The frame artwork is in `src/lib/frame.js` and the ticket artwork is in `src/lib/tickets.js`.

### Rules the system enforces
* An attendee can never receive more tickets than they purchased.
* Ticket numbers are unique across the whole database and never reused.
* Once generated, a ticket stays with its attendee. An admin cannot lower someone's purchased count below the number of tickets already generated.
* A ticket can win only once.

## Tests
`supabase/test/` contains a SQL test suite (42 checks covering access control, idempotency, rate limiting, draws and randomness) and the local testing tools that were used to test the site end to end before release.
