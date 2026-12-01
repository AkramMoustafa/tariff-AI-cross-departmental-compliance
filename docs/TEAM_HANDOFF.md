# NomiAI — Engineering Team Handoff

**For:** incoming engineers / contractors joining the project
**Last updated:** October 2026
**Repo root:** `C:\Tariffs\ComplianceAI-Platform` (Windows dev); production deployment TBD.

Read this whole document before touching the code. The system has a specific shape and a few non-obvious design choices that will trip you up if you don't understand them.

---

## 1. What NomiAI is

NomiAI is a **landed-cost calculator for US importers**. The core user flow:

1. Procurement/trade-compliance team uploads a purchase order (or enters product details manually).
2. The platform classifies each line item to an HS code using an AI classifier.
3. For each HS code + country of origin, it looks up:
    - Base import duty from HTS Chapters 1–97.
    - Any applicable Chapter 99 surcharges (Section 301, 232, 201, IEEPA, reciprocal tariffs, etc.).
4. It returns an estimated **landed cost** = invoice value + freight + insurance + duty + CBP fees.
5. The user approves/rejects/escalates the PO.

Users: procurement officers, trade-compliance managers, supply-chain ops teams at **import-heavy enterprises** (automotive, pharmaceuticals, electronics, industrial machinery).

**Public promise** (as of the current narrow-launch): "Know your real landed cost before you approve the PO."

---

## 2. Current product scope (narrow launch)

The product was recently narrowed to a single visible feature: **landed-cost + HS classification at `/tariffs`**. Everything else is hidden behind a feature flag.

### Feature flag mechanics

```
frontend/.env  →  VITE_SHOW_ADVANCED=false   (default; narrow launch)
                  VITE_SHOW_ADVANCED=true    (full product: PO review, suppliers, compliance, risk)
```

The flag is read by `frontend/src/featureFlags.ts` and consumed by:

- `frontend/src/App.tsx` — route gating (~29 non-core routes wrapped in `{SHOW_ADVANCED && ...}`).
- `frontend/src/tariffs_engine/sidebar.tsx` — sidebar nav items.
- `frontend/src/compliance_team/routes.tsx` — `RootRedirect` role-based routing.
- `frontend/src/PO/PrePOReview.tsx` — Step 4 (risk analysis) UI.
- Catch-all route redirects to `/tariffs` when flag is off.

**No code was deleted during the narrow-launch.** Flipping `VITE_SHOW_ADVANCED=true` and restarting Vite restores the full product (PO wizard with 4 steps, supplier intelligence, compliance governance, multi-role dashboards, Nomi Pulse market intel, etc.).

### Landing page copy

All public-facing marketing text was rewritten to the single landed-cost promise. See commit `fef805de` for the diff. Hero, pain points, workflow, features, pricing — all pivoted. If the team decides to re-launch the broader product, the landing page copy will need to be re-written too (or feature-flagged by section).

---

## 3. Technical architecture

### High-level stack

```
Frontend          React + TypeScript + Vite + MUI v6
                  Dev: npm run dev → http://localhost:8501
                  Prod: served from https://nomioc.com (per .env.production)

Backend           FastAPI (Python 3.11+) + SQLAlchemy
                  Dev: python -m src.api.main_api → http://localhost:8000
                  Entry point: src/api/main_api.py:app

Database          Postgres on Neon (serverless)
                  URL in .env as DATABASE_URL
                  Current host: ep-misty-hat-afacpizh.c-2.us-west-2.aws.neon.tech

LLM               OpenAI GPT-4o (via official Python SDK v2.37+)
                  OPENAI_API_KEY in .env
                  Used for: HS classification, product description improvement,
                  Chapter 99 PDF extraction, U.S. note HS-scope extraction

Vector DB         Qdrant (configured, used for HS search / semantic lookup)
                  QDRANT_URL / QDRANT_API_KEY in .env

Payments          Stripe (STRIPE_* in .env)

Email             SendGrid (SENDGRID_API_KEY in .env)

Auth              JWT (JWT_SECRET in .env), SessionProvider at frontend/src/api/
```

### Request flow for the primary (landed-cost) path

```
User at /tariffs
    ↓
TariffCalculatorPage (frontend/src/tariffs_engine/tariffs.tsx)
    ↓ HTTP
POST /tariffs/calculate_duty  (src/api/NewTariffEngine/tariff_route.py)
    ↓
engine.get_tariff_with_duty_payable(hs, origin, customs_value, freight, insurance)
    ↓
    ├── get_tariff_api(hs, origin)                           → tariffs_basic_data (Ch 1-97)
    ├── get_section301_duty(hs, origin)                      → chapter99_provisions (new table)
    │       (thin wrapper over get_applicable_chapter99_duties)
    └── calctor_service.calculate_total_duty_payable(...)    → math
    ↓
JSON response → UI renders breakdown
```

---

## 4. Repository structure

Only the directories you need to touch for current workstreams:

```
.
├── frontend/                                   # React dashboard
│   ├── .env                                    # VITE_* vars (gitignored)
│   ├── package.json
│   └── src/
│       ├── App.tsx                             # route list (feature-flag gated)
│       ├── featureFlags.ts                     # SHOW_ADVANCED
│       ├── tariffs_engine/                     # /tariffs page + sidebar
│       ├── PO/                                 # PO review wizard (hidden under flag)
│       ├── landingpage/                        # public landing + navbar + pricing
│       ├── dashboard/                          # /dashboard/* (hidden under flag)
│       ├── compliance_team/                    # role dashboards (hidden under flag)
│       ├── Supplier/                           # supplier intel (hidden under flag)
│       └── api/                                # API client, SessionProvider
│
├── src/api/                                    # FastAPI backend
│   ├── main_api.py                             # app = FastAPI(); router mounts
│   ├── NewTariffEngine/                        # <-- WHERE MOST ACTIVE WORK IS
│   │   ├── engine.py                           # duty calc orchestrator
│   │   ├── tariff_route.py                     # /tariffs/* endpoints
│   │   ├── tariff_service.py                   # base HTS lookup
│   │   ├── calctor_service.py                  # customs-value → duty math
│   │   ├── models_ch99.py                      # SQLAlchemy models for new tables
│   │   ├── migrations/                         # SQL migrations (manual, numbered)
│   │   │   ├── 001_create_chapter99_provisions.sql
│   │   │   └── 002_create_chapter99_hs_scope.sql
│   │   ├── ingestion/                          # <-- Chapter 99 pipeline
│   │   │   ├── ch99_schemas.py                 # Pydantic schemas
│   │   │   ├── ch99_page_finder.py             # definitional-page filter
│   │   │   ├── ch99_extractor.py               # GPT-4o PDF extractor
│   │   │   ├── ch99_postprocess.py             # cross-page + date fixing
│   │   │   ├── ch99_ingest.py                  # DB upsert for provisions
│   │   │   ├── ch99_notes_extractor.py         # U.S. note HS-list extractor
│   │   │   └── ch99_notes_ingest.py            # DB upsert for scope rows
│   │   ├── Basic Tariff Data/                  # legacy base-HTS CSV + ingest
│   │   ├── Section301/                         # legacy Section 301 scripts (kept for rollback)
│   │   └── rules/                              # hand-curated JSON for USMCA, cars, steel
│   ├── hs_search/                              # AI HS-code search endpoint
│   ├── hs_classify/                            # AI HS-code classification endpoint
│   ├── agents/                                 # LangGraph PO-risk agent (narrow-launch hidden)
│   ├── payments/                               # Stripe + billing routes
│   └── (many more supporting modules)
│
├── docs/                                       # Documentation
│   ├── TEAM_HANDOFF.md                         # <-- THIS FILE
│   ├── tariffs/
│   │   └── chapter99-ingestion-plan.md         # original plan for the Ch 99 pipeline
│   └── sanctions/, trade/                      # other topic areas
│
├── .env                                        # all secrets (gitignored)
├── .env.development, .env.production
├── requirements.txt                            # Python deps
├── api.py                                      # OPENAI_API_KEY loader/validator
├── dev.ps1                                     # starts backend + Stripe webhook listener
├── venv/                                       # Python virtualenv (gitignored)
└── (various data files — all gitignored)
```

### Files NOT in git (so you'll need to generate or receive them separately)

- `.env` — all API keys, DB URL, secrets. Must be present to run backend.
- `frontend/.env` — frontend env vars (`VITE_API_BASE_URL`, `VITE_SHOW_ADVANCED`).
- `src/api/NewTariffEngine/Section301/Chapter 99_*.pdf` — large PDFs, kept out of git.
- `extraction_failures/`, `extraction_failures_*/` — per-run failure logs.
- `ingestion_runs/` — per-run changelog JSONs.
- `ch99_*.json` — all extracted/intermediate JSON files at project root.
- `venv/` — Python virtualenv.
- `node_modules/`.

The `.gitignore` is explicit about all of this.

---

## 5. Local development setup

### 5.1 Prerequisites

- Python 3.11+ (3.11.x works; untested on 3.12 but should).
- Node.js 20+ with npm.
- PostgreSQL client tools (optional, for `psql` migrations).
- A copy of `.env` and `frontend/.env` with real secrets. These are not in git — get them from the previous engineer or regenerate.
- A copy of the latest USITC Chapter 99 PDF — put it at `src/api/NewTariffEngine/Section301/Chapter 99_2026HTSRev21.pdf` (or whichever revision is current).

### 5.2 Backend

```bash
# One-time setup
python -m venv venv
./venv/Scripts/python.exe -m pip install -r requirements.txt

# Running
# Option A: use the dev script (also starts Stripe webhook listener)
./dev.ps1

# Option B: just the backend
./venv/Scripts/python.exe -m src.api.main_api
# Serves at http://localhost:8000
# OpenAPI docs: http://localhost:8000/docs
```

### 5.3 Frontend

```bash
cd frontend
npm install
npm run dev
# Serves at http://localhost:8501
# Vite reads frontend/.env on startup — restart after changing env vars.
```

### 5.4 Database

Postgres on Neon (shared across dev + prod currently — be careful).

The two Chapter 99 tables and the base HTS table all live in the same `neondb` database:

- `tariffs_basic_data` — ~17,000 rows (HTS Chapters 1–97, loaded from `output_hts_enriched.csv`).
- `chapter99_provisions` — 188 rows (Chapter 99 surcharge rules).
- `chapter99_hs_scope` — 5,052 rows (HS codes resolved from U.S. notes).

To apply a new migration manually:
```bash
export $(grep -E '^(DATABASE_URL)=' .env | xargs)
psql "$DATABASE_URL" -f src/api/NewTariffEngine/migrations/00N_whatever.sql
```

To browse: Neon Console at https://console.neon.tech → SQL Editor.

### 5.5 Running the Chapter 99 extraction pipeline end-to-end

Costs ~$10–15 per full extraction of a new PDF revision.

```bash
# Step 1: identify definitional pages (free, no LLM)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_page_finder \
    "src/api/NewTariffEngine/Section301/Chapter 99_2026HTSRev21.pdf" \
    --out ch99_definitional_pages.json

# Step 2: extract provisions from definitional pages (uses GPT-4o)
./venv/Scripts/python.exe -c "
import json, logging
logging.basicConfig(level=logging.INFO)
from src.api.NewTariffEngine.ingestion.ch99_extractor import extract_pdf
pages = [x['page']-1 for x in json.load(open('ch99_definitional_pages.json'))]
provisions = extract_pdf('src/api/NewTariffEngine/Section301/Chapter 99_2026HTSRev21.pdf', page_range=pages)
with open('ch99_definitional.json','w') as f:
    json.dump([p.model_dump(mode='json') for p in provisions], f, indent=2, default=str)
"

# Step 3: post-process (no LLM, fixes cross-page HS lists + date source)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_postprocess \
    ch99_definitional.json \
    --pdf "src/api/NewTariffEngine/Section301/Chapter 99_2026HTSRev21.pdf" \
    --out ch99_definitional_v2.json

# Step 4: dry-run ingest (reads existing rows, computes diff)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_ingest ch99_definitional_v2.json
# Review the changelog in ingestion_runs/, then:
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_ingest ch99_definitional_v2.json --commit

# Step 5: extract U.S. note HS-scope lists (new in Oct 2026)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_notes_extractor \
    "src/api/NewTariffEngine/Section301/Chapter 99_2026HTSRev21.pdf" \
    --out ch99_notes_full.json

# Step 6: ingest HS-scope rows
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_notes_ingest \
    ch99_notes_full.json --commit
```

See `docs/tariffs/chapter99-ingestion-plan.md` for the deep dive on each stage.

---

## 6. The Chapter 99 ingestion pipeline (deep dive)

This is the biggest active system in the codebase. If you understand this, you understand the product.

### 6.1 Problem it solves

US importers pay base duty (from HTS Chapters 1–97) **plus** Chapter 99 surcharges (Section 301 on China, Section 232 on steel/aluminum/autos, Section 201 safeguards, IEEPA national-emergency tariffs, 2025 reciprocal tariffs, etc.). Miss a Chapter 99 provision and the duty is off by 10–50%.

Chapter 99 changes constantly (multiple USTR actions per month in 2025). The old system had four hardcoded Chapter 99 codes in a Python script and manual CSV updates. The new system:

- Parses the USITC Chapter 99 PDF with GPT-4o to produce structured provisions.
- Resolves HS-code scopes via U.S. note references.
- Stores everything in Postgres as the deterministic source of truth.
- Produces a changelog on each refresh.

### 6.2 Pipeline stages

**Stage 0 — Source:** USITC Chapter 99 PDF (818 pages, 14 MB, released as revisions ~monthly). Download the latest from https://hts.usitc.gov/current and drop into `src/api/NewTariffEngine/Section301/`.

**Stage 1 — Page finder** (`ch99_page_finder.py`): regex scan to find pages with real provision definitions (vs. continuation pages). Pure PyPDF2, no LLM. Prevents the LLM from hallucinating provisions on pages that are just lists of HS codes.

**Stage 2 — Extractor** (`ch99_extractor.py`): per-page GPT-4o call with structured outputs. Splits the source PDF per page, uploads to OpenAI Files API, calls `chat.completions.parse()` with a Pydantic schema. Retry wrapper handles transient API errors; failure logging writes per-page errors to `extraction_failures/`. Prompt is in `SYSTEM_PROMPT` constant — tightened in October 2026 for better authority classification.

**Stage 3 — Postprocess** (`ch99_postprocess.py`): no LLM calls. For each LIST provision, verifies HS codes against the source page and scans ±1 adjacent pages (handles cross-page HS lists). Classifies each `effective_date` as `explicit` (found in text) or `pdf_revision` (LLM fallback — flagged for human review).

**Stage 4 — Ingest** (`ch99_ingest.py`): within-input dedup, diff against DB by `(chapter99_code, effective_date)`, writes changelog JSON, UPSERTs on `--commit`. Dry-run is the default. Includes NUL-byte sanitizer because USITC PDFs occasionally embed `\x00` in text.

**Stage 5 — Note extractor** (`ch99_notes_extractor.py`): GPT-4o call per candidate note page, returns `(chapter99_code, hs_code)` pairs by reading U.S. note subsection markers like `20(b)`, `20(c)`, etc.

**Stage 6 — Note ingest** (`ch99_notes_ingest.py`): similar diff/upsert for `chapter99_hs_scope`.

**Stage 7 — Query** (`engine.py:get_applicable_chapter99_duties`): one SQL query with GIN indexes, LATERAL join to `chapter99_hs_scope` when provision has resolved rows. `DISTINCT ON (chapter99_code) ORDER BY effective_date DESC` gives point-in-time semantics.

### 6.3 Current DB state (as of October 2026)

```
chapter99_provisions:    188 rows
  IEEPA         78    (national-emergency / reciprocal / fentanyl)
  SECTION_232   50    (steel / aluminum / autos / copper)
  SECTION_201   35    (safeguards)
  SECTION_301   23    (China retaliatory)
  OTHER          2    (genuinely ambiguous)

chapter99_hs_scope:     5,052 rows across 160 distinct provisions
  SECTION_301   3,811  (Lists 1, 2, 3, 4A almost fully resolved)
  IEEPA         1,653
  SECTION_201     671
  SECTION_232     279
```

### 6.4 Known data-quality caveats

- **138 of 157 effective dates** in the Rev2 extraction fell back to the PDF revision date (`2026-01-01`). These are flagged with `effective_date_source='pdf_revision'` and need human review against the actual Federal Register effective dates (Section 301 List 1 is 2018-06-20, etc.).
- **Exception resolver is not built**: `chapter99_provisions.exceptions_json.product_exceptions` holds references like `"products described in 9903.01.02"` as free text. The engine can't follow these references yet.
- **Specific/compound duty math is not implemented**: the extractor captures `specific_rate_json` correctly, but `calctor_service.calculate_total_duty_payable()` only handles ad valorem percentages. 1 compound and 1 specific-rate provision exist in the DB and are flagged in the API response but not multiplied into the total duty.

---

## 7. What's working end-to-end

### 7.1 Landed-cost calc for most POs (ad valorem only)

For a product like `HS=2710.19.30, origin=CN`:

1. User enters product on `/tariffs`.
2. Base duty rate pulled from `tariffs_basic_data`.
3. `get_applicable_chapter99_duties()` returns all applicable Chapter 99 provisions (Section 301 List 1 at 25%, IEEPA China fentanyl at 10%, etc.).
4. `sum_chapter99_ad_valorem()` adds them up.
5. Total duty = (base_rate + sum of Chapter 99 ad valorem) × customs_value.
6. Response renders in the UI.

Verified: HS 8471.30.01.60 CN laptop correctly excludes Section 301 List 1 (not in scope). HS 2710.19.30 CN petroleum correctly includes it.

### 7.2 HS classification + search

- Endpoint: `POST /hs1/auto-classify1` and `GET /hs/search?q=...`.
- Backend: `src/api/hs_classify/`, `src/api/hs_search/`.
- UI: used by `ProductValidationCard.tsx` in the PO wizard (hidden under flag).
- Pre-existing — the team didn't build this; it's inherited.

### 7.3 Chapter 99 pipeline

Full extraction → ingest → query cycle validated. Rev21 was ingested in October 2026. Next revision will trigger diff detection in the changelog.

---

## 8. Known gaps and missing pieces

Ordered by impact on landed-cost accuracy:

| Piece | Impact | Status | Effort |
|---|---|---|---|
| CBP user fees (MPF 0.3464%, HMF 0.125%) | Every PO is off by ~0.5% | Not implemented | 1 hour |
| Specific/compound duty math | Breaks for products with per-unit duties | Data captured, math not implemented | 1 day |
| Section 301 List 4A HS scope | Over-matches on consumer electronics | 86 codes resolved; more to go | 1 day of re-extraction |
| Exclusion resolver (follow `9903.01.02` references in `exceptions_json`) | Over-matches when a product is actually exempt | Not implemented | 2–3 days |
| Rules of origin verification (USMCA, GSP, KORUS, etc.) | Over-reports duty for FTA-eligible goods | Not implemented | 1–2 months, needs trade lawyer |
| Antidumping/countervailing duties (AD/CVD) | Under-reports duty for ~800 active orders (mostly steel, chemicals, apparel) | Not implemented | 1–2 weeks for US import of Commerce Dept data |
| Historical effective dates | Dates default to PDF revision date, not real EO dates | 138 rows flagged for review | 4–8 hours of manual review |
| USTR Section 301 exclusion riders | Some product sub-classes are exempt from a List even if their HS code is in scope | Free-text in `exceptions_json`, not resolved | 2–3 days |

### Everything NOT in the Chapter 99 PDF

- **CBP user fees** — statutory, hardcode. Current rates at https://www.cbp.gov/trade/entry-summary/user-fees.
- **AD/CVD orders** — Commerce Dept. Download monthly from https://www.usitc.gov/trade_remedy/current_cases.htm.
- **Rules of origin for FTAs** — each agreement's Annex, e.g. USMCA Annex 4-B.
- **Preferential rates (Column 1 Special)** — in `tariffs_basic_data` but qualification check isn't automated.

---

## 9. Immediate priorities

In recommended order of execution. Each is scoped to deliver visible user value quickly.

### P0 (do before anything else)

1. **Hardcode CBP user fees** in `calctor_service.calculate_total_duty_payable()`. ~1 hour. Every PO becomes more accurate immediately.
2. **Add specific/compound duty math**. The data is in `chapter99_provisions.specific_rate_json`. Need to multiply by shipment quantity. ~1 day.
3. **Add a disclaimer banner** to the landed-cost UI: "Estimate — excludes AD/CVD and some preferential rates. Confirm with licensed customs broker before PO approval." Legal safety.

### P1

4. **Section 301 Lists 4A/4B HS scope re-extraction**. The main thing causing over-match now that Lists 1/2/3 are resolved. Run `ch99_notes_extractor.py` on pages 400–500 (empirically where Lists 4A/4B HS tables live in Rev21). ~$3, 10 minutes.
5. **Build the exclusion resolver**. Walk `exceptions_json.product_exceptions`, follow `9903.XX.YY` references to their resolved `chapter99_hs_scope`, and exclude those HS codes at query time. ~2 days.
6. **Audit the 138 pdf_revision effective dates**. Match them against known USTR/EO publication dates. Can be done by a trade compliance intern with the Federal Register.

### P2

7. **AD/CVD ingestion**. Scrape USITC's active orders Excel monthly, parse into a new `addcvd_orders` table keyed by (country, exporter, HS code). Add parallel engine lookup. ~1–2 weeks.
8. **FTA preferential rate workflow**. Users supply a certificate-of-origin flag per line item; if yes, use Column 1 Special rate. Full rules-of-origin verification is out of scope for the first pass.

### P3

9. **Historical duty queries**. The engine already accepts `on_date` — expose it in the UI so users can ask "what was the duty on this HS on 2024-03-15?". Useful for auditors.
10. **Periodic refresh automation**. Scheduled job (cron or similar) that pulls the latest USITC HTS CSV and Chapter 99 PDF monthly, runs the pipeline, writes a changelog, notifies the team.
11. **Federal Register monitoring**. Use the `GOVINFO_API_KEY` in `.env` to subscribe to USTR Federal Register notices. Trigger a diff-ingest when a new proclamation is published, between full PDF refreshes.

### Not recommended (for a startup-sized team)

- Building Avalara-grade from scratch. See section 10.

---

## 10. Strategic context: build vs. buy

See internal discussion for details; summary:

**You compete with Avalara AvaTax Cross-Border, Descartes CustomsInfo, Thomson Reuters ONESOURCE** — all 20+ year old products with 40–60 person engineering teams dedicated to tariff data. Matching their data accuracy fully would take 2–3 years and perpetually requires a trade compliance expert on staff.

**NomiAI's actual moat** is NOT tariff accuracy — it's:

- **Speed**: 30-second PO analysis vs. 2-day broker turnaround.
- **UX**: a procurement officer can approve a PO without opening a 300-page tariff manual.
- **AI classification**: product description → HS code in one step.
- **Workflow integration**: PO review, supplier intel, broker handoff baked in.

**Recommended trajectory:**

- **Months 1–6:** Ship with current data + CBP fees + specific duty math + big disclaimer. Target 20 paying customers.
- **Months 6–18:** When customers specifically complain about AD/CVD or rules-of-origin accuracy, license commercial data from Descartes or Avalara (~$15–25k/year). You own the UX; they own the long-tail data.
- **Months 18–36:** As revenue scales, selectively in-source data for high-volume categories (steel, autos, electronics) where your customers concentrate. Keep partnering for everything else.

**Do not build Avalara.** Build the Stripe-of-tariff-compliance: wrap commercial data in a 10× better developer and user experience.

---

## 11. Reference documents in this repo

- `docs/TEAM_HANDOFF.md` — this file.
- `docs/tariffs/chapter99-ingestion-plan.md` — the original Phase 1–5 plan for the Chapter 99 pipeline. Useful if you want the "why" behind design decisions.
- `frontend.md` — frontend layout / what each component does.
- `README.md` (root) — legacy README from the ComplianceAI era. Outdated; update when you can.
- `src/api/NewTariffEngine/engine.py` — docstrings on every public function. Read these.
- `src/api/NewTariffEngine/ingestion/*.py` — each module has a top-of-file docstring explaining what it does.

---

## 12. Operational notes

### 12.1 Credentials (in `.env`, gitignored)

All secrets live in `.env` at the project root. Backend reads with `python-dotenv`. Required for backend to start:

- `DATABASE_URL` — Neon Postgres (dev and prod currently share this; **separate them for production launch**).
- `OPENAI_API_KEY` — for HS classify, Chapter 99 extraction, note extraction.
- `JWT_SECRET` — auth token signing.
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY` — payments.
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME` — S3 for file storage (sanctions, CFR data, uploads).
- `SENDGRID_API_KEY` — transactional email.
- `GOVINFO_API_KEY` — Federal Register API (currently unused; available for P3 monitoring work).
- `NEO4J_*` — graph DB (used by some advanced features behind the flag).
- `QDRANT_URL`, `QDRANT_API_KEY` — vector DB for HS semantic search.

**Rotate every secret in `.env` on handoff.** The previous engineer has seen all of them.

### 12.2 Deployment

- Frontend deploys to Vercel or similar (not currently automated).
- Backend deploys as a Python service; no CI/CD defined yet.
- Database is on Neon (serverless, scales to zero when idle; cold start ~1–2s).
- Production URL is `https://nomioc.com` (frontend) + `https://api.nomioc.com` (backend).

A proper CI/CD pipeline is **not** set up. Early priority for the team.

### 12.3 Monitoring

Not configured. Add:

- Sentry (frontend + backend) for error tracking.
- OpenAI usage dashboard for cost monitoring (extraction runs are expensive — ~$10–15 per full PDF).
- Neon metrics for DB query performance.

---

## 13. Git conventions and recent history

### 13.1 Convention

- Commits use conventional-commits-style prefixes: `feat(scope):`, `fix(scope):`, `refactor:`, `docs:`.
- Each commit's body explains the "why" and the specific changes.
- Co-author tag `Co-Authored-By: Claude Opus 4.7` on commits that were drafted with AI assistance (the team can drop this).
- Branches: not formalized yet. `main` is the only long-lived branch currently.

### 13.2 Recent commits (October 2026)

```
cbaa6bb5  feat(tariffs): tighten authority classification in extraction prompt
e0b24a52  feat(tariffs): resolve Chapter 99 HS scope via U.S. notes join
951b240b  fix(tariffs): strip Postgres-illegal NUL bytes from extracted text before INSERT
98b181f3  feat(tariffs): AI-powered Chapter 99 ingestion pipeline + generalized duty engine
fef805de  feat: narrow launch to landed-cost + HS, gate everything else behind SHOW_ADVANCED
```

### 13.3 Uncommitted work on the branch at time of handoff

Check `git status` after cloning. Several files have pre-existing modifications (not necessarily ready to commit):

- `.gitignore` — pattern additions for Chapter 99 extraction artifacts.
- `frontend/package.json` + `package-lock.json` — dep bumps.
- `frontend/src/PO/*.tsx` — some pre-session edits to the PO flow.
- `src/api/agents/nodes/risk_node.py` — in-progress agent work.

Review each before committing; some may be intentionally held back.

---

## 14. Contact / escalation

- **Codebase owner:** Akram Moustafa (moust1am@cmich.edu). The person hiring the team.
- **Legal / trade compliance questions:** no in-house counsel currently. Recommend engaging a licensed customs broker before any production launch with real importers.
- **OpenAI billing / rate limits:** check with Akram. Current spend during Chapter 99 ingestion development was ~$50–100 total.
- **Neon / Stripe / SendGrid accounts:** owned by Akram.

---

## 15. First-week checklist for the new team

1. [ ] Get `.env` and `frontend/.env` from Akram.
2. [ ] Get the latest Chapter 99 PDF; drop at `src/api/NewTariffEngine/Section301/`.
3. [ ] Clone the repo. Run backend + frontend locally. Verify `/tariffs` loads at http://localhost:8501.
4. [ ] Hit `POST /tariffs/calculate_duty` with HS 8471.30.01.60, origin CN. Verify response includes `chapter_99_code: "9903.88.15"` or similar.
5. [ ] Read `docs/tariffs/chapter99-ingestion-plan.md`.
6. [ ] Read `src/api/NewTariffEngine/engine.py` end to end.
7. [ ] Read all docstrings in `src/api/NewTariffEngine/ingestion/*.py`.
8. [ ] Run the ingestion pipeline on a fresh copy of the Chapter 99 PDF (dry-run only). Confirm the changelog shows 0 added/modified (data is current).
9. [ ] Ship P0 item #1: hardcode CBP user fees in `calctor_service`.
10. [ ] Set up Sentry on backend + frontend.

Welcome aboard.
