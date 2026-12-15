# DPC Finder

A search-and-locate directory for **direct primary care (DPC)** practices at **https://dpcfinder.org**. Enter a ZIP code and your age to see each practice's monthly fee for that age, joining fee, first-year cost, hours and contact details, on a map and in a list. Practices can add or update their own listing; you approve changes in `/admin`.

**Stack:** Next.js 16 (App Router, TypeScript) · Turso (libSQL) database · Netlify hosting · Leaflet + MapLibre with OpenFreeMap tiles.

## Project layout

| Path | What it is |
|---|---|
| `app/page.tsx` | Home: the finder (map, list, filters, compare) |
| `app/practice/[id]/` | One page per practice, for search engines and sharing |
| `app/admin/` | Your admin: leads, practice submissions, partners, invoices (password protected) |
| `app/clinic/` | Partner practices' dashboard: monthly report, requests, listing, billing |
| `app/employers/` | For employers: small businesses ask to be matched with practices |
| `app/api/` | `practices` (search near a point), `zip/[zip]` (ZIP → map point), `submissions` (add/update/report forms), `track` (listing views and taps on Call, Website, Directions), `leads` (patient requests), `employers` (employer requests) |
| `components/` | `Finder` (main UI), `MapView`, `Detail`, `Dialogs` (compare, submit), `Lead` (request form), `Extras` (verified listing photos, video, prices) |
| `lib/` | `db.ts` (Turso queries), `apply.ts` (publishing a submission), `partners.ts` (partner accounts, listing links), `leads.ts` (requests, activity, monthly reports, employer requests), `screening.ts` (the screening questions), `clinic.ts` (clinic logins), `format.ts`, `auth.ts` |
| `proxy.ts` | Sends signed-out visitors from `/admin` to the sign-in page (Next 16's replacement for middleware) |
| `db/schema.sql` | Database tables |
| `scripts/` | `db-setup`, `discover` (find practices nationwide), `check-status` (drop closed ones) |
| `data/practices.json` | Starter listings, imported on first setup |

## 1. Create the Turso database

```bash
brew install tursodatabase/tap/turso   # if you don't have the CLI
turso auth login
turso db create dpcfinder
turso db show dpcfinder --url          # → TURSO_DATABASE_URL
turso db tokens create dpcfinder       # → TURSO_AUTH_TOKEN
```

Copy `.env.example` to `.env` and fill in `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and a long random `ADMIN_PASSWORD` (for example from `openssl rand -base64 24`). Then:

```bash
npm install
npm run db:setup     # creates the tables and imports data/practices.json (safe to re-run after updates: it adds new tables)
npm run dev          # http://localhost:3000
```

For offline development you can use `TURSO_DATABASE_URL=file:local.db` instead.

## 2. Deploy to Netlify

1. Push this repo to GitHub.
2. In Netlify: **Add new site → Import an existing project**, pick the repo. Netlify detects Next.js; `netlify.toml` sets the build.
3. **Site configuration → Environment variables**: add `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `ADMIN_PASSWORD`.
4. Deploy.

### Move dpcfinder.org from GitHub Pages to Netlify

1. In Netlify: **Domain management → Add a domain** → `dpcfinder.org` (and `www.dpcfinder.org`).
2. At your registrar, replace the four GitHub `A` records and four `AAAA` records for `@`:
   - Best, if your registrar supports it: an `ALIAS`/`ANAME` (or flattened `CNAME`) for `@` pointing to `apex-loadbalancer.netlify.com`.
   - Otherwise: one `A` record for `@` pointing to `75.2.60.5`.
   - Change the `www` `CNAME` from `YOUR-USERNAME.github.io` to your Netlify address (`something.netlify.app`).
   - Or switch the domain's nameservers to Netlify DNS and let Netlify manage all of it.
3. In the GitHub repo, turn off Pages (**Settings → Pages → Source: None**) and delete `.github/workflows/pages.yml`.
4. Netlify issues the HTTPS certificate automatically once DNS points to it.

## Reviewing submissions

Visitors use **Add your practice**, **I run this practice** and **Report outdated info**. Submissions are saved in the `submissions` table (emails are never shown publicly). Sign in at `/admin` with `ADMIN_PASSWORD` to see each one side by side with the current listing:

- **Approve and publish** updates the listing (and places new practices on the map with the US Census geocoder).
- **Edit before publishing** lets you fix a field (as JSON) first.
- **Reject** with an optional reason.
- A "They closed" report, once approved, marks the practice closed and hides it.

Submissions are limited to 10 an hour per connection, and a hidden field catches most bots.

## Leads: patient requests, partners and reports

DPC Finder is a neutral directory that earns from leads. Every listing is ranked the same way (distance, then the filters and sort the visitor picks); nobody can pay to be shown first.

**What patients do.** Every open listing has **Book a free intro call** and **Ask a question**, or **Join the waitlist** when the practice says it's full. Before the request is sent, the patient answers a few screening questions: who would join (just me, a couple, a family of N), age, ZIP, when they want to start, current coverage (HSA, high-deductible plan, Medicare…) and monthly budget. The server adds the distance from their ZIP and the monthly fee DPC Finder showed them at their age. A practice reads it as, for example, *Family of 4 · 6 mi away · Wants to start this month · Has an HSA · Saw your $89/mo price*. Answers are remembered on the patient's device, so asking a second practice takes seconds. One request per practice per visitor per day, at most 5 an hour.

**Where a request goes.**
- Listing run by an active **partner**: straight to the partner's dashboard (`/clinic/requests`) and, unless they turned it off, an email to everyone on the account, with Reply-To set to the patient. If the partner set a booking link (Calendly and the like), the patient is offered it right after requesting an intro call.
- Any other listing: it waits under **Leads** in `/admin` (`ADMIN_NOTIFY_EMAIL` gets a heads-up). Send it to the practice with the prefilled email; it also pitches becoming a partner. **Unclaimed listings people asked about this month** is your sales list.

**Employers (`/employers`).** Small businesses describe their team (size, ZIP, who it covers, budget, timing, what they offer today). Under **Leads → Employer requests**, tick 2–3 partner practices nearby (listed within 30 miles, partners first) and send. Each becomes an employer request in that partner's dashboard.

**Partners (`/admin/partners`).** A partner is a practice business that pays DPC Finder under a plan agreed with them offline. Prices never appear on the site or in the partner's dashboard. Under **Agreement**, choose how each one pays: a **flat monthly fee**, or **per request** (a price per patient request and per employer request, the form starts at $25 and $200, plus an optional base fee). Waitlist sign-ups are never billed. Practices ask to become partners from **For practices → Become a partner**; their requests show at the top of the Partners page.
1. **Set up partner** (from a request, or **New partner**), with the plan you agreed.
2. **Link their listing.** Linking marks it **Verified** and routes its requests to them. Only link a practice you've confirmed runs it.
3. **Create invite link** and send it. The link works once and expires in 14 days.

**Partner dashboard (`/clinic`).**
- **Report**: listing views, requests (intro calls, questions, employers), booked intro calls and new members, calls, website visits and directions, compared with the month before, for any of the last 6 months, plus a 30-day chart. Each person is counted once a day; bots aren't counted; no IP addresses are stored.
- **Requests**: the inbox, with a status for each: New, Contacted, Intro call booked, Joined, Not a fit, Spam or fake. Booked and Joined feed the report. Spam or fake requests don't count in the report (or toward a per-request bill).
- **Your listing**: changes that go live straight away because the listing is verified as theirs: taking new patients (or full, with a waitlist), an About text, up to 8 photos (links to images on their own site), a YouTube or Vimeo video, services included, a member price list ("Lipid panel: $8") and a booking link. Prices by age, hours and address still go through review.
- **Billing**: the amount due with a **View and pay** button per invoice (the invoice's "How to pay" note says how), and past payments. No prices are shown; changes to the plan go through billing@.

**Monthly reports.** Early each month, on Partners, use **Email monthly reports to every partner** for last month (or **Email report** on one partner). Each report says how many people viewed the listing, asked to hear from them, booked a call and joined, with the change on the month before. A month is never sent twice unless you tick "Send again". Reports and request emails need email set up (see `.env.example`).

**Invoicing (`/admin/invoices`).** At the start of each month, **Create drafts for every partner** for last month. Each invoice has one line, "DPC Finder partnership, {Month}": the flat fee, or for per-request partners the base fee plus every billable request delivered that month. On a per-request partner's page you can stop billing a single request (**Don't bill**), then refresh the draft. Send the bills, then **Mark sent** and **Mark paid**. Partners see the same status under Billing.

**Upgrading from sponsored listings.** `npm run db:setup` moves the old data over: sponsored clicks become listing views (impressions are dropped), Request-info messages become questions, paused sponsors become active partners, and their linked listings become Verified. Existing accounts start on a flat fee of $0, so nothing is billed until you record each partner's plan.

## Growing the list nationwide

```bash
# Most complete: the NPPES monthly file (free, ~1 GB zip) from https://download.cms.gov/nppes/NPI_Files.html
# ("Full Replacement Monthly NPI File"). Unzip it, then pass the folder:
npm run discover -- --nppes ~/Downloads/NPPES_Data_Dissemination_December_2026

npm run discover -- --npi-api                 # quicker: NPI Registry API, names that start with the keywords
npm run discover -- --npi-api --states NC,MD  # some states only
npm run discover -- --osm                     # OpenStreetMap
npm run discover -- --npi-api --dry-run       # preview into data/candidates.json; changes nothing
```

Discovery finds practices whose names include "Direct Primary Care", "DPC", "Direct Care" and similar, in primary-care specialties, places them with the Census geocoder, and adds new ones as **basic listings** ("Details not checked yet") without duplicating existing ones. Practices it can't place go to `data/unplaced.json`. Spot-check `"confidence": "medium"` matches.

Sources: NPI Registry/NPPES and the Census geocoder are public data. OpenStreetMap data is © OpenStreetMap contributors (ODbL); OSM-sourced listings keep `src: "OpenStreetMap"`. Google data is only used to check open/closed status, never stored.

## Filling in prices and details (`npm run enrich`)

Listings found by discovery start with only a name, address and phone. `npm run enrich` researches each one:

1. Finds the practice's own website (the listing's site if known, otherwise Claude Haiku looks it up with Claude's web search, skipping directories like Yelp or Healthgrades).
2. Reads the home page and up to 4 pricing, membership, FAQ or about pages, respecting `robots.txt`.
3. Has Claude pull out only what the site states: monthly fee by age, joining fee, family pricing, taking new patients, hours, clinicians, ages seen, how to reach the doctor, discounts, and whether it's really direct primary care. It also checks the site belongs to that practice.
4. Queues the result in `/admin` as a submission, with short quotes from the site and the pages it read, for you to approve. Sites that clearly aren't DPC are queued as "isn't a DPC practice" reports; approving one removes the listing.

```bash
# .env needs ANTHROPIC_API_KEY (console.anthropic.com)
npm run enrich -- --state NC --limit 10 --dry-run   # try a few, queue nothing
npm run enrich -- --state NC                        # one state
npm run enrich                                      # everything still missing prices
```

It skips listings it has already researched, so you can stop and rerun. A summary of every listing (prices found, no website, not DPC, errors) goes to `data/enrich-report.csv`.

In `/admin`, spot-check a few, then **Publish researched prices** publishes every automated result that found prices in one go. Ones without prices, and "not DPC" reports, stay for one-by-one review. Published listings show "Prices come from the practice's website" until the monthly status check confirms they're open.

Cost: everything runs on Claude Haiku 5.5. Each listing reads about 5,000–10,000 words of website text, and listings without a website use up to 2 web searches ($10 per 1,000 searches). The run prints its token and search totals at the end.

## Google reviews (`npm run google:match`)

Practice pages (and the practice drawer in search) show the practice's Google rating and up to 5 reviews, with a link to all of them on Google Maps.

**What's stored, and what isn't.** Google's terms let you keep a place's **place ID** but not its rating, reviews, name or address. So each practice is looked up on Google **once**, and only its place ID is saved (`practices.gplace`). The rating and reviews are fetched live from Google when a visitor scrolls to them (`/api/reviews/[id]`), and they're never stored or cached. Bots get nothing, and pages where nobody scrolls that far cost nothing.

**Setup.**
1. In the Google Cloud console, create a project with billing, enable **Places API (New)**, and create an API key. Restrict the key to the Places API (New).
2. Add it to `.env` and to Netlify's environment variables as `GOOGLE_MAPS_API_KEY`. The key is only used on the server.
3. Run `npm run db:setup` (adds the place ID columns), then match the practices:

```bash
npm run google:match -- --state NC --limit 20 --dry-run   # try a few, store nothing
npm run google:match                                      # this month's share (see below)
```

**1,000 a month.** The script sends at most **1,000 Google requests per calendar month**. It counts them in the database (`google_usage`) across every run, including dry runs, and stops when the month's 1,000 are used, so running it twice can't go over. `.github/workflows/google-match.yml` runs it on the 1st of each month, so about 3,100 practices take four months. After that it only looks up new practices. It goes in order of value: verified (partner) listings first, then open practices, then the most viewed. Add repo secrets `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `GOOGLE_MAPS_API_KEY` for the workflow (the status check uses the same ones). To start this month without waiting for the 1st, run `npm run google:match` once, or use **Run workflow** on GitHub. Change the limit with `--monthly 500`.

The script stores a match only when the name agrees and the Google place is close to the listing's address (within 150 m, or 1 km for a near-exact name). It skips other kinds of business such as dentists, vets and pharmacies. Anything doubtful stays unmatched. Every result, with a Google Maps link to check it, goes to `data/google-match-report.csv`. Already-checked practices are skipped, so you can stop and rerun; `--redo` checks them all again (still within the monthly limit). If Google retires a place ID, the practice page clears it, and the next run looks it up again.

**Fixing a match.** `/admin` → **Practices** has a **Google** column showing Linked, No match or Not looked up. Under **Edit**, paste a place ID (Google's Place ID Finder shows the ID for any business) or a Maps link containing `query_place_id=`. Save it empty to remove the Google listing.

**Cost.** Matching is one Text Search request per practice, at most 1,000 a month. The monthly status check (`check-status`) uses the same kind of request, so it shares Google's free allowance. Showing reviews is one Place Details request each time a visitor scrolls to them, on the more expensive tier that includes reviews. Both have a monthly free allowance; see Google's Places API pricing page for current numbers. Set a budget alert and a daily quota on the key in Google Cloud. Google ratings must not be added to the page's structured data (schema.org ratings), because Google's rules don't allow ratings taken from another site.

## Keeping listings current

```bash
npm run check-status                    # needs GOOGLE_MAPS_API_KEY (Places API (New)) in .env
npm run check-status -- --state NC
npm run check-status -- --stale 6       # only listings not checked in 6 months
```

The `Check practices are still open` GitHub workflow runs this monthly. Add repo secrets `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` and `GOOGLE_MAPS_API_KEY` to turn it on. It writes to the database directly, so the site updates without a redeploy.

## Map

[OpenFreeMap](https://openfreemap.org) vector tiles (free, no key) drawn with MapLibre through `@maplibre/maplibre-gl-leaflet`, recolored to the app's palette in `components/MapView.tsx` (`PALETTE`, light and dark). Attribution to OpenFreeMap, OpenMapTiles and OpenStreetMap is shown on the map. Without WebGL it falls back to standard OpenStreetMap tiles. ZIP lookups use OpenStreetMap Nominatim, cached for 30 days per ZIP.

## Disclaimer

DPC isn't health insurance. Listings are for information only and aren't medical, legal or insurance advice.
