# DPC Finder

A search-and-locate directory for **direct primary care (DPC)** practices, like Zocdoc without the booking and without needing the practices to sign up. Enter a ZIP code and your age to see each practice's monthly fee for that age, enrollment fee, first-year cost, hours, contact info and what's included. Results are listed and shown on an OpenStreetMap map.

Live at **https://dpcfinder.org**.

It's a static site (plain HTML, CSS and JavaScript, no build step), so it runs free on GitHub Pages.

## Features

- Search by ZIP code (any US ZIP) or "Near me" (browser location)
- Prices for your age, plus one-time fees and a first-year cost
- Filter by distance, maximum monthly fee, accepting new patients, in-person or virtual
- Sort by distance, monthly fee or first-year cost
- Map with numbered pins (Leaflet + OpenStreetMap)
- Practice cards with call, website and directions buttons, plus full details
- Compare up to 3 practices side by side
- Hides practices that are permanently closed and flags ones that can't be confirmed open
- "Report outdated info" form (not wired to a backend yet)
- Remembers your search in the browser

## Deploy to GitHub Pages

1. Create a new repository on GitHub (for example `dpc-finder`). Don't add a README.
2. From this folder:
   ```bash
   git init
   git add .
   git commit -m "DPC Finder"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/dpc-finder.git
   git push -u origin main
   ```
3. On GitHub, open the repo's **Settings → Pages** and set **Source** to **GitHub Actions**.
4. The included workflow (`.github/workflows/pages.yml`) deploys on every push to `main`. Your site will be at `https://YOUR-USERNAME.github.io/dpc-finder/`.

## Custom domain (dpcfinder.org)

- DNS at your registrar: four `A` records for `@` pointing to 185.199.108.153, 185.199.109.153, 185.199.110.153 and 185.199.111.153; four `AAAA` records for `@` pointing to 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153 and 2606:50c0:8003::153; and a `CNAME` for `www` pointing to `YOUR-USERNAME.github.io`.
- GitHub: Settings → Pages → Custom domain → `dpcfinder.org`, then tick Enforce HTTPS once it's offered.
- No `CNAME` file is needed, because the site deploys with a custom Actions workflow.

## Run it locally

The page loads its data with `fetch`, so open it through a local server, not by double-clicking `index.html`:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Editing the listings

All practices live in `data/practices.json`. Each entry:

| Field | Meaning |
|---|---|
| `id` | Unique short id |
| `name`, `city`, `addr` | Display name, area label, full address |
| `lat`, `lng` | Map position (`null` for virtual practices) |
| `phone`, `web` | Contact (`null` if unknown) |
| `tiers` | Monthly prices by age: `[[minAge, maxAge, price], ...]`, or `null` if not posted |
| `start`, `startText` | One-time fee in dollars (`null` if unknown) and its label |
| `other`, `family` | Other fees and family pricing, as text |
| `acc` | Accepting new patients: `true`, `false` or `null` (unknown) |
| `mode` | `"in"` (in-person) or `"virtual"` |
| `hours`, `doc`, `since`, `ages`, `talk`, `disc` | Hours, doctor, year opened, ages seen, how to reach the doctor, what's discounted |
| `src`, `checked` | Where the data came from and when it was last checked (`YYYY-MM`) |
| `status` | `"open"`, `"closed"` (hidden from results) or `"unverified"` (shown with a warning) |
| `statusChecked`, `statusSrc`, `statusNote` | When and how the status was checked, and an optional explanation |
| `note` | Optional extra note |

The current listings cover the Raleigh–Durham, NC area and were gathered from public practice profiles (DPC Frontier, BBB and business listings) in December 2026. They haven't been confirmed with the practices, so prices and availability may be out of date.

## Keeping listings current

Practices close and move, so check status regularly.

- **By script:** `GOOGLE_MAPS_API_KEY=your-key node scripts/check-status.mjs` looks up each practice with the Google Places API (New) and sets `status` to `open`, `closed` or `unverified`.
- **Automatically:** add a repository secret named `GOOGLE_MAPS_API_KEY` (Settings → Secrets and variables → Actions). The `Check practices are still open` workflow then runs on the 1st of each month, commits any changes and redeploys the site. Without the secret it skips.

The December 2026 check found Raleigh Direct Primary Care permanently closed (now hidden), Doctor Direct moved to 5620 Six Forks Rd, and no current listing for Olical Health (shown with a warning).

## Map and lookups

- Map: [OpenFreeMap](https://openfreemap.org) vector tiles (free, no API key, no usage limits) drawn with MapLibre GL through the `maplibre-gl-leaflet` plugin, recolored to the app's palette in `recolor()` in `js/app.js` (light and dark versions; edit `PALETTE` to change colors). Attribution to OpenFreeMap, OpenMapTiles and OpenStreetMap is shown on the map and in the footer. If WebGL isn't available, the map falls back to standard OpenStreetMap tiles.
- ZIP lookup: a built-in list for Raleigh–Durham ZIPs, and [Nominatim](https://nominatim.org/) for any other US ZIP (limit about 1 request per second; fine for personal use).

## Ideas for next steps

- Wire "Report outdated info" to a form service or small API
- Add more regions (Maryland next) and a script that refreshes `practices.json`
- Let practices claim and update their own listing
- Insurance pairing: show DPC fee plus a bronze or short-term plan as a total monthly cost

## Disclaimer

DPC isn't health insurance. Listings are for information only and aren't medical, legal or insurance advice.
