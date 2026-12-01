# What we are building — Chapter 99 tariff extraction with AI

## The problem in one sentence

US import duty on any product is `base duty + stacked Chapter 99 surcharges`, and the Chapter 99 surcharges (Section 301 China tariffs, Section 232 steel/aluminum, Section 201 safeguards, IEEPA national-emergency / reciprocal tariffs) **change constantly, live in a 800-page USITC PDF, and have historically been maintained by hand**. Miss a surcharge and the duty on a PO is wrong by 10–50%.

**We are building an AI pipeline that turns that PDF into a queryable database so our engine can calculate landed cost automatically and refresh when USITC publishes a new revision.**

That's the whole mission. Everything below is in service of that.

---

## What we extract

Two kinds of data, two tables.

### Table 1: `chapter99_provisions`

The **legal rules themselves**. One row per Chapter 99 provision.

Each row answers: "what is heading 9903.XX.YY, what duty does it impose, who does it apply to, when did it start?"

```
chapter99_code       e.g. "9903.88.01"
authority            SECTION_301 | SECTION_232 | SECTION_201 | IEEPA | RECIPROCAL | OTHER
additional_rate      numeric percent (25.0, not "25%")
rate_type            AD_VALOREM | SPECIFIC | COMPOUND | FREE
hs_scope             TEXT[] — which base HS codes this provision affects
hs_scope_type        LIST | ALL | ALL_CHAPTER | RANGE
origin_scope         TEXT[] — ISO-2 country codes, "ALL" if everywhere
effective_date       DATE
expires_date         DATE | NULL
exceptions_json      JSONB — carve-outs (specific products or companies)
legal_description    TEXT — verbatim legal language from the PDF
source_pdf, source_pages, extracted_at, reviewed_by, ...
```

The whole universe of Chapter 99 provisions is ~175–200 total codes. We currently have 188 rows in the DB.

### Table 2: `chapter99_hs_scope`

The **real HS code lists** that each provision applies to. One row per `(chapter99_code, hs_code)` pair.

Why this exists: when a provision says `"products of China classified in the subheadings enumerated in U.S. note 20(b) to subchapter III"`, the actual list of HS codes lives in a *different* part of the HTS (the "U.S. notes"). Our main extractor can't resolve that cross-reference, so we built a second extractor that reads the U.S. notes directly.

```
chapter99_code       e.g. "9903.88.01"  (logical link to the provision)
hs_code              e.g. "2710.19.30"  (one specific HS code in the list)
included             BOOLEAN  (false = this HS is EXCLUDED from the provision)
source_note          "20(b)"
source_pdf, source_pages, extracted_at, ...
```

~5,052 rows currently. 160 of the 188 provisions have at least some resolved HS scope.

---

## How we extract it — the AI pipeline

Six stages. The LLM is used **only at extraction time**. Postgres is the oracle at query time (we never ask the LLM "what's the duty on X" — we ask Postgres).

```
                       USITC Chapter 99 PDF (~800 pages, ~15 MB)
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Stage 1: Page finder (ch99_page_finder.py)              │
          │  - PyPDF2 reads every page locally (no LLM, no cost)    │
          │  - Regex-matches definitional phrases                   │
          │    "For the purposes of heading 9903..."                │
          │    "As provided in heading 9903..."                     │
          │    "shall be subject to an additional"                  │
          │  - Returns the ~122 pages that actually DEFINE          │
          │    provisions (vs. the ~700 pages that are just         │
          │    continuation HS-code columns).                       │
          │                                                         │
          │  WHY: GPT-4o hallucinates on continuation pages — it    │
          │  "recognizes" codes from training data and invents      │
          │  rules that aren't on the page. Only feeding it         │
          │  definitional pages solves this.                        │
          └─────────────────────────────────────────────────────────┘
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Stage 2: Provision extractor (ch99_extractor.py)        │
          │  For each definitional page:                            │
          │   - Split one page out of the PDF with PyPDF2           │
          │   - Upload the mini-PDF to OpenAI Files API             │
          │   - Call client.chat.completions.parse() with:          │
          │       model = "gpt-4o"                                  │
          │       response_format = Chapter99Page (Pydantic)        │
          │       system prompt = strict parsing rules              │
          │   - OpenAI's structured outputs enforce our JSON shape  │
          │   - Pydantic re-validates on our side (defense-in-depth)│
          │   - Delete the uploaded file                            │
          │   - Retry wrapper handles transient network errors      │
          │   - Failures logged per-page to extraction_failures/    │
          │                                                         │
          │  Returns a list of validated Chapter99Provision objects │
          │  per page.                                              │
          └─────────────────────────────────────────────────────────┘
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Stage 3: Postprocess (ch99_postprocess.py)              │
          │  No LLM calls. Pure PyPDF2.                             │
          │   (a) Cross-page HS lists: a provision's definition is  │
          │       on page N but its HS codes are on page N+1. We    │
          │       verify each HS code against the source page and   │
          │       scan ±1 adjacent pages. source_pages becomes a    │
          │       list, not a single integer.                       │
          │   (b) Date source: the LLM is prompted to fall back to  │
          │       the PDF revision date when no explicit date is    │
          │       on the page. We mark these as                     │
          │       effective_date_source = "pdf_revision" so a human │
          │       can review them later.                            │
          └─────────────────────────────────────────────────────────┘
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Stage 4: Provision ingest (ch99_ingest.py)              │
          │   - Dedup within the input by                           │
          │     (chapter99_code, effective_date). Prefer rows with  │
          │     a real rate over cross-reference "shells".          │
          │   - Diff against existing chapter99_provisions rows:    │
          │       added    — in input, not in DB                    │
          │       modified — same key, different content            │
          │       unchanged                                         │
          │       flagged_missing — in DB, absent from input        │
          │                         (not auto-deleted; needs review)│
          │   - Write a changelog to ingestion_runs/*.json          │
          │   - Dry-run default; --commit upserts to Postgres       │
          │   - Strips NUL bytes before INSERT (Postgres rejects    │
          │     them in TEXT/JSONB)                                 │
          └─────────────────────────────────────────────────────────┘
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Stage 5: U.S. note HS-list extractor                    │
          │ (ch99_notes_extractor.py)                               │
          │   - Regex finder identifies candidate pages: ≥10 HS     │
          │     codes visible AND a Chapter 99 reference nearby     │
          │   - Per-page GPT-4o call returns                        │
          │     (chapter99_code, hs_code, source_note) tuples       │
          │   - Explicit prompt: "do not invent codes from training │
          │     knowledge — emit only codes visible on the page."   │
          └─────────────────────────────────────────────────────────┘
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ Stage 6: HS-scope ingest (ch99_notes_ingest.py)         │
          │   - Within-input dedup (merges source_pages when the    │
          │     same pair appears on multiple pages)                │
          │   - UPSERT into chapter99_hs_scope                      │
          └─────────────────────────────────────────────────────────┘
                                        │
                                        ▼
                       Postgres: chapter99_provisions + chapter99_hs_scope
                                        │
                                        ▼
          ┌─────────────────────────────────────────────────────────┐
          │ engine.get_applicable_chapter99_duties(                 │
          │   hs_code, origin_country, on_date, primary_only=False  │
          │ )                                                       │
          │                                                         │
          │  One SQL query returns every applicable provision for   │
          │  this (HS, origin, date) tuple, point-in-time deduped.  │
          │                                                         │
          │  Matching rules:                                        │
          │   - hs_scope matches at any HS granularity              │
          │     (10/8/6/4-digit + chapter + "ALL" sentinel)         │
          │   - origin_scope match with "ALL" sentinel              │
          │   - effective_date <= on_date AND                       │
          │     (expires_date IS NULL OR expires_date > on_date)    │
          │   - LATERAL join to chapter99_hs_scope: if a provision  │
          │     has resolved HS scope rows, the queried HS must be  │
          │     in them (otherwise fall back to hs_scope array).    │
          │   - DISTINCT ON (chapter99_code) ORDER BY                │
          │     effective_date DESC picks the latest valid version. │
          └─────────────────────────────────────────────────────────┘
```

**No LLM calls at duty-calc time.** The pipeline is a one-way street: PDF → structured rows → Postgres. The engine query is pure SQL.

---

## Why this architecture

Three design choices worth defending:

**1. Per-page extraction, not per-document.**
Keeps failures localized (one bad page doesn't lose 50 provisions), keeps each prompt small enough for strict-mode JSON schemas, lets us retry individual pages or escalate to a stronger model.

**2. Definitional-page filter upstream of the LLM.**
GPT-4o hallucinates on continuation pages because it recognizes HS codes from training data and invents rules around them. The regex filter cuts the extraction surface from 800 pages to ~122 and eliminates the hallucination.

**3. LLM is a parser, not an oracle.**
At query time we query Postgres. If a customs auditor asks "why 25%?", the answer is `source_pdf='Chapter 99_2026HTSRev21.pdf', source_pages=[253], legal_description=verbatim text`. We can defend every row.

---

## What this gets us at runtime

For a PO:

```
HS code             →  base duty rate (tariffs_basic_data, Chapters 1–97)
HS code + origin    →  all applicable Chapter 99 surcharges  (chapter99_provisions)
                       with resolved HS scope filtering       (chapter99_hs_scope)
                       at point-in-time                       (effective_date, expires_date)
                       ↓
                       stacked ad valorem percentage
                       ↓
                       × customs value (invoice + freight + insurance)
                       ↓
                       estimated duty payable
```

A laptop from China (HS 8471.30.01.60) today:
- Base duty: 0% (Column 1 General for Chapter 84)
- 9903.88.15 Section 301 List 4A: 7.5%
- 9903.01.24 IEEPA China fentanyl: 10%
- Section 301 List 1 (9903.88.01) correctly **excluded** because the resolved HS scope list doesn't include 8471.30.
- Total: 17.5% ad valorem.

A barrel of petroleum from China (HS 2710.19.30):
- Base duty: 10.5¢/bbl (specific — not yet handled by our math)
- 9903.88.01 Section 301 List 1: 25% — **correctly matches** because 2710.19.30 is in the resolved scope
- IEEPA fentanyl: 10%
- Total: 35%+ ad valorem.

Before we built this, the system had **four hardcoded Chapter 99 codes** and the laptop would have returned "0% Chapter 99" — missing both the Section 301 List 4A and the IEEPA fentanyl stack.

---

## What's good enough right now

- 188 provisions in Postgres covering ~95% of the Chapter 99 universe.
- 5,052 HS-scope rows resolving Section 301 Lists 1/2/3 and most of 4A, plus IEEPA, Section 232, Section 201 scopes.
- Pipeline reproducible on any new PDF revision (~$10–15, ~15 min, auto-diff vs. previous ingest).
- Changelog per run so you know what changed between USITC revisions.

## What's still missing

- **138 effective dates default to the PDF revision date**, not real EO publication dates. Flagged with `effective_date_source='pdf_revision'` for a human-review pass.
- **Exception resolver** (follow `exceptions_json.product_exceptions` references like "except products described in 9903.01.02"). Data captured; code not written.
- **Specific and compound duty math** (per-unit duties like "15.4¢/kg"). Captured in `specific_rate_json`; not multiplied into totals yet.
- **CBP user fees** (MPF 0.3464%, HMF 0.125%) — flat federal fees, hardcode in `calctor_service`.
- **Antidumping / countervailing duties (AD/CVD)** — totally separate data source (Commerce Dept), not in Chapter 99 PDF at all.
- **Rules of origin** for FTA preferential rates — out of scope of this pipeline, needs a trade lawyer.

---

## Running the pipeline

Full end-to-end on a fresh PDF revision:

```bash
# 1. Drop the new PDF into src/api/NewTariffEngine/Section301/

# 2. Find definitional pages (free)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_page_finder \
    "src/api/NewTariffEngine/Section301/Chapter 99_<revision>.pdf" \
    --out ch99_definitional_pages.json

# 3. Extract provisions (~$10, ~12 min)
./venv/Scripts/python.exe -c "
import json
from src.api.NewTariffEngine.ingestion.ch99_extractor import extract_pdf
pages = [x['page']-1 for x in json.load(open('ch99_definitional_pages.json'))]
provisions = extract_pdf('<pdf path>', page_range=pages)
json.dump([p.model_dump(mode='json') for p in provisions],
          open('ch99_definitional.json','w'), indent=2, default=str)
"

# 4. Postprocess (free)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_postprocess \
    ch99_definitional.json \
    --pdf "<pdf path>" \
    --out ch99_definitional_v2.json

# 5. Dry-run ingest (free) → review changelog in ingestion_runs/
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_ingest \
    ch99_definitional_v2.json

# 6. Commit if changelog looks right
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_ingest \
    ch99_definitional_v2.json --commit

# 7. Extract U.S. note HS-scope lists (~$12, ~15 min)
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_notes_extractor \
    "<pdf path>" --out ch99_notes_full.json

# 8. Ingest scope rows
./venv/Scripts/python.exe -m src.api.NewTariffEngine.ingestion.ch99_notes_ingest \
    ch99_notes_full.json --commit
```

Total cost per full refresh: **~$25**. Total time: **~30 min**.

Compare to the old process: trade compliance manager manually diffs the new PDF against the previous one, edits a Python file to add new 9903.XX.YY codes, hand-curates CSVs for the HS lists, re-ingests. ~2–3 days per refresh. We cut that to half an hour.

---

## TL;DR

- **What:** Convert the USITC Chapter 99 PDF into two Postgres tables so our landed-cost engine can calculate duty correctly on any (HS code, origin, date) tuple.
- **How:** Local regex finder → GPT-4o per-page extraction with Pydantic validation → local postprocessing → Postgres UPSERT with changelog. Separate pipeline for the U.S. note HS-scope lists.
- **Why GPT-4o:** USITC PDFs have narrative legal text (exceptions, dates, carve-outs) that regex parsers can't handle. The LLM handles the language; Postgres handles the lookup.
- **Why safe:** LLM is used only at extraction time. Every row has `source_pdf` + `source_pages` so we can trace it back to the law. Dry-run + changelog on every ingest.
- **Current state:** 188 provisions, 5,052 HS-scope rows, pipeline reproducible on any new revision in ~30 min / $25.
