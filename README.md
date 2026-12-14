# DPC Finder

A search-and-locate directory for **direct primary care (DPC)** practices at **https://dpcfinder.org**. Enter a ZIP code and your age to see each practice's monthly fee for that age, joining fee, first-year cost, hours and contact details, on a map and in a list. Practices can add or update their own listing; you approve changes in `/admin`.

**Stack:** Next.js 16 (App Router, TypeScript) · Turso (libSQL) database · Netlify hosting · Leaflet + MapLibre with OpenFreeMap tiles.

## Project layout

| Path | What it is |
|---|---|
| `app/page.tsx` | Home: the finder (map, list, filters, compare) |
| `app/practice/[id]/` | One page per practice, for search engines and sharing |
| `app/admin/` | Your admin: practice submissions, sponsors, invoices (password protected) |
| `app/clinic/` | Sponsor clinics' dashboard: clicks, leads, budget, billing |
| `app/api/` | `practices` (search near a point), `zip/[zip]` (ZIP → map point), `submissions` (add/update/report forms), `track` (sponsored views, clicks, taps), `leads` (Request info) |
| `components/` | `Finder` (main UI), `MapView`, `Detail`, `Dialogs` (compare, submit) |
| `lib/` | `db.ts` (Turso queries), `apply.ts` (publishing a submission), `sponsors.ts` (sponsorships, billing rules, stats), `clinic.ts` (clinic logins), `format.ts`, `auth.ts` |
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

## Sponsored listings (pay per click)

Clinics pay to appear at the top of results, clearly marked **Sponsored**, with a star on their map pin and an optional one-line message. You set each clinic's price per click and monthly budget; you invoice them yourself.

**Selling a sponsorship (in `/admin/sponsors`):**
1. **New sponsor**: clinic name, contact, price per click, monthly budget, reach (miles) and tagline.
2. **Link their listing** (search by name). A listing can have only one sponsor.
3. **Create invite link** for their email and send it to them. The link works once and expires in 14 days; they choose a password and land on their dashboard. The same button sends a password-reset link later.

**How placement and billing work:**
- Up to 2 sponsored listings show at the top of a search when the searcher is within the sponsor's reach and the listing matches their filters. A sponsored listing isn't repeated in the regular results.
- A **paid click** is someone opening the sponsored listing. Not charged: repeat clicks from the same visitor within 24 hours, known bots, and anything past the monthly budget. Once the budget is used up, the listing stops showing as sponsored until next month (it stays in regular results).
- **Leads** (free to the clinic, shown in both dashboards): "Request info" form submissions, plus taps on Call, Website and Directions from a sponsored listing or the clinic's practice page.
- Visitors are identified only by a hash that changes daily; no IP addresses are stored.
- To remove charges for clicks you think are fraudulent, use **Remove charges for suspicious clicks** on the sponsor's page.

**Invoicing (in `/admin/invoices`):** at the start of each month, **Create invoices for every sponsor** for the previous month, send the bills from your own tool (QuickBooks, Wave, Stripe Invoicing…), then **Mark sent** and **Mark paid**. Clinics see the same status on their Billing page.

**Clinic dashboard (`/clinic`):** this month's spend against budget, paid clicks, views and click-through rate, leads and cost per lead, a 30-day chart, a patient-request inbox with status (new, contacted, closed), pause/resume, monthly budget, tagline and invoices. Only you can change the price per click and reach, or lift a suspension.

Request-info leads appear in the dashboard only; there are no email alerts yet. To add them later, connect an email service (such as Resend) in `app/api/leads/route.ts`.

Sponsored placements are labeled as ads, as US advertising rules (FTC) require. Keep taglines factual.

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
