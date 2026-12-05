# Broadband Atlas

**A 3D globe of where US homes and businesses still lack wired 100/20 Mbps broadband, built entirely from free, public data.**

![Broadband Atlas: the globe zooms into the US, flies to Nebraska showing broadband gaps and Spectrum/Cox coverage, then zooms into Lincoln where individual address points appear](docs/media/broadband-atlas.webp)

<sub>Opening view → Nebraska gaps (red) with Spectrum and Cox coverage → address points in Lincoln.</sub>

Broadband Atlas puts FCC broadband availability data on an interactive 3D globe. Each hexagon shows how many locations in that small area are served, partly served, or left out, and which cable providers report coverage there. Zoom in far enough and the individual address points appear along the streets, each colored by its area's status.

> Data so far: **Nebraska** and **Arizona** (FCC Broadband Data Collection, June 2026 release). More states are added by running the pipeline for them.

## What's on the globe

| Layer | What it shows |
|---|---|
| **Broadband gaps** | Hexagons with locations that have no wired 100/20 Mbps service. Brighter red means a larger share unserved. |
| **Spectrum coverage** | Hexagons where Charter (Spectrum) reports cable or fiber service. |
| **Cox coverage** | Hexagons where Cox reports cable or fiber service. |
| **Expansion targets** | Gap hexagons next to existing Spectrum or Cox coverage: the cheapest places to extend a network. |
| **Addresses (zoom in)** | Every address near the camera once you zoom in to neighborhood level, colored green (served), amber (partly served), red (gap) or grey (no FCC data). Apartments and suites are grouped per building: click one to see its unit count and every unit number. |

Spectrum and Cox are separate toggles, so you can compare their footprints or show one at a time.

## How it works

```
FCC BDC API ──┐
              ├─► broadband-pipeline (Python + DuckDB + H3) ──► GeoJSON layers ──► Broadband Atlas (CesiumJS globe)
NAD/Overture ─┘
```

The data is built by the companion repo **[broadband-pipeline](https://github.com/Omega741/broadband-pipeline)**:

1. **Ingest:** downloads FCC location coverage (served/unserved, plus Charter and Cox filings) and National Address Database points via Overture Maps.
2. **Transform:** DuckDB models stage the raw files and roll locations up into H3 resolution-8 hexagons (~0.7 km²) with gap shares, provider counts and top speeds.
3. **Export:** writes one GeoJSON Lines file per globe layer, plus address points grouped per building and split into H3 resolution-7 tiles (~5 km²) so the globe loads only the area you're looking at.

### Why hexagons and not exact homes?

The FCC publishes coverage per *location ID*, but the coordinates for those IDs come from a licensed dataset (the CostQuest Fabric) that isn't public. The FCC's public files do give each location's H3 hexagon, so the atlas shows coverage per hexagon. It places real addresses from the National Address Database inside those hexagons. An address in a "Cox coverage" hexagon is in an area Cox serves, not necessarily a confirmed Cox-serviceable address.

## Quick start

Requires Node.js 24 (24.14 or newer) or 26.

```bash
git clone https://github.com/Omega741/Broadband-Atlas.git
cd Broadband-Atlas
npm install
npm run dev          # http://localhost:4173
```

The globe runs without data, but the broadband layers need the pipeline's output:

1. Run `broadband-pipeline` (see its README) to produce `data/output/globe/`.
2. Copy that folder's contents into `public/atlas-data/` here (it is gitignored):

```
public/atlas-data/
  atlas_gaps.geojsonl
  atlas_spectrum.geojsonl
  atlas_cox.geojsonl
  atlas_expansion.geojsonl
  addresses/index.json
  addresses/<h3 cell>.geojsonl
```

Optional: add a free [Cesium ion](https://ion.cesium.com/) token as `CESIUM_ION_TOKEN` in `.env` for 3D buildings and terrain.

## Tests

```bash
# Windows: run with globs (npm test exceeds the command-line length limit)
node --import=./build/registerVue.js --import=./src/testSupport/loadCatalogs.mjs --test "src/**/*.test.mjs" "server/**/*.test.mjs" "build/**/*.test.mjs"

# macOS / Linux
npm test
```

The atlas-specific code and tests live in `src/atlas/`.

## Project layout

| Path | What's there |
|---|---|
| `src/atlas/` | Broadband layers, address tile loader, welcome card, US start view |
| `public/atlas.css` | Hides inherited controls this project doesn't use |
| `public/atlas-data/` | Pipeline output (not committed) |
| everything else | The globe engine inherited from God's Eye View |

## Data sources

- **FCC Broadband Data Collection**: fixed broadband availability by location, June 2026 release ([broadbandmap.fcc.gov](https://broadbandmap.fcc.gov)).
- **U.S. DOT National Address Database**, via [Overture Maps](https://overturemaps.org) addresses.
- **H3** hexagonal grid by Uber.
- Base imagery and terrain as configured in the globe engine (see `THIRD_PARTY_NOTICES.md`).

## Credits

Built on **[God's Eye View](https://github.com/bilawalsidhu/gods-eye-view)** by Bilawal Sidhu, an open-source CesiumJS globe released under the MIT License. Broadband Atlas keeps that license (see `LICENSE`). It adds the broadband layers, the address tiles and a US-focused interface, and hides the engine's unrelated features. The God's Eye View name belongs to its owners; this project isn't affiliated with or endorsed by them.

## Author

Joey · B.S. in Data Science (in progress). Broadband Atlas and its data pipeline, [broadband-pipeline](https://github.com/Omega741/broadband-pipeline), are portfolio projects in data engineering and geospatial analysis.
