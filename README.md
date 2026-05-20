# GolfGlobe

The world's golf courses on an interactive 3D globe.

- **Curated tier** — ~50 hand-built courses with rich metadata: every Open / US Open / Masters / PGA / Ryder Cup host, plus top-100 greats. Designer, year, yardage, par, course type, prestige, championship history (full year ranges), Wikimedia photo and Wikipedia link.
- **Discovered tier** — every `leisure=golf_course` polygon in OpenStreetMap, deduped and centroid-tagged. Sourced via Overpass API in 38 regional chunks (`scripts/fetch-osm-courses.mjs`).
- Built with Next.js 16 (App Router) + Mapbox GL JS satellite-streets globe + Tailwind v4 + framer-motion.

## Local dev

```bash
npm install
echo "NEXT_PUBLIC_MAPBOX_TOKEN=pk.your-token" > .env.local
npm run dev
```

Open http://localhost:3000.

## Updating the discovered course dataset

```bash
node scripts/fetch-osm-courses.mjs    # writes src/data/discovered-courses.json
node scripts/verify-coords.mjs        # sanity-check curated coords against OSM
node scripts/apply-coord-patches.mjs  # apply safe corrections
```

## Deploy

Push to GitHub, import into Vercel, set `NEXT_PUBLIC_MAPBOX_TOKEN` in the project's environment variables. No backend services to configure - everything is static + a Wikipedia image proxy at `/api/wiki-image`.

## Data attribution

OSM data: © OpenStreetMap contributors, licensed under [ODbL](https://opendatacommons.org/licenses/odbl/). Images via Wikipedia REST API.
