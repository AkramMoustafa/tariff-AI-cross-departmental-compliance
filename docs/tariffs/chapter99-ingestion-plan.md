# Chapter 99 ingestion plan — brief for ChatGPT

Feed this to ChatGPT (GPT-4o or newer) one phase at a time. Each phase has a concrete deliverable. Don't skip phases — they build on each other.

---

## Context (give ChatGPT this first)

I'm building NomiAI, a landed-cost calculator for US importers. The backend is FastAPI + Postgres, in `C:\Tariffs\ComplianceAI-Platform`.

Tariffs are calculated by stacking:
- **Base duty** from HTS Chapters 1–97 (per HS code, from Column 1 General / Special / Column 2).
- **Chapter 99 surcharges** that apply on top (Section 301, Section 232, Section 201, 2025 reciprocal tariffs, country-specific additional duties).

Currently, Chapter 99 ingestion is manual and only covers China Section 301 — four hardcoded Chapter 99 codes. We need to generalize this.

### What exists today

- **Database:** Postgres via `DATABASE_URL`. SQLAlchemy ORM.
- **Base HTS table:** `tariffs_basic_data` loaded from `output_hts_enriched.csv` by `src/api/NewTariffEngine/Basic Tariff Data/posgtgressTariffIngestion.py`.
- **Section 301 tables:** `section301_scope`, `section301_chapter99` loaded from CSVs by `src/api/NewTariffEngine/Section301/IngestSection301.py`.
- **Chapter 99 PDFs (source documents):** `src/api/NewTariffEngine/Section301/Chapter 99_2026HTSRev2.pdf`, `China Tariffs_2024HTSRev5.pdf`.
- **Hardcoded extractor:** `src/api/NewTariffEngine/Section301/extract_9903.88.py` — filters `htsdata.csv` to a hardcoded set of four Chapter 99 codes.
- **Engine queries:** `src/api/NewTariffEngine/engine.py` has `is_subject_to_section301()` and `get_section301_duty()` that query the old tables.
- **Rate parsing:** `engine.py:parse_ad_valorem_rate()` extracts the first number from strings like "25%", "7.5%", "Free".
- **LLM key:** `OPENAI_API_KEY` is already in env. Use GPT-4o with PDF input via the Files API, or Responses API with structured outputs.

### Goal

Replace the hardcoded Section 301 extraction with a **general Chapter 99 ingestion pipeline** that:
1. Parses any Chapter 99 PDF page into structured rows via LLM.
2. Stores them in **one** generalized table that covers Section 301, 232, 201, reciprocal tariffs, and future provisions.
3. Lets `engine.py` return all applicable Chapter 99 surcharges for a given `(hs_code, origin_country, date)` tuple with one SQL query.
4. Produces a changelog when new PDFs are ingested (what rows added / changed / removed).

Non-goals: no LLM calls at duty-calc time. The LLM is a parser at ingest time; Postgres is the oracle at query time.

---

## Phase 1 — Design the generalized schema

**Deliverable:** SQL migration file that creates one new table `chapter99_provisions` and leaves old tables intact (so we can roll back).

**Target schema:**

```sql
CREATE TABLE chapter99_provisions (
  id                SERIAL PRIMARY KEY,
  chapter99_code    VARCHAR(16) NOT NULL,          -- "9903.88.03"
  authority         VARCHAR(32) NOT NULL,          -- "SECTION_301" | "SECTION_232" | "SECTION_201" | "RECIPROCAL" | "OTHER"
  hs_scope          TEXT[] NOT NULL,               -- e.g. ["8471.30", "8471.41.01.00", ...]
  hs_scope_type     VARCHAR(16) NOT NULL,          -- "LIST" | "RANGE" | "ALL_CHAPTER" (for parsing)
  origin_scope      TEXT[] NOT NULL,               -- ISO-2: ["CN"], ["CN","HK"], ["ALL"]
  additional_rate   NUMERIC(8,4),                  -- 25.0000 for "25%" ad valorem
  rate_type         VARCHAR(32) NOT NULL,          -- "AD_VALOREM" | "SPECIFIC" | "COMPOUND" | "FREE"
  specific_rate_json JSONB,                        -- for SPECIFIC/COMPOUND: {"amount": 15.4, "unit": "kg", "plus_percent": 2.5}
  effective_date    DATE NOT NULL,
  expires_date      DATE,                          -- NULL = indefinite
  exceptions_json   JSONB,                         -- any carve-outs (specific companies, product sub-types)
  legal_description TEXT NOT NULL,                 -- raw legal language from PDF for audit trail
  source_pdf        VARCHAR(256) NOT NULL,         -- "Chapter 99_2026HTSRev2.pdf"
  source_page       INTEGER NOT NULL,
  extracted_at      TIMESTAMP DEFAULT NOW(),
  extracted_by      VARCHAR(32) DEFAULT 'llm',     -- 'llm' or 'human_override'
  reviewed_by       VARCHAR(64),                   -- NULL until a human signs off
  reviewed_at       TIMESTAMP
);

CREATE INDEX idx_ch99_hs_scope ON chapter99_provisions USING GIN (hs_scope);
CREATE INDEX idx_ch99_origin ON chapter99_provisions USING GIN (origin_scope);
CREATE INDEX idx_ch99_effective ON chapter99_provisions (effective_date, expires_date);
```

**Success criteria:** The migration runs cleanly on a fresh DB. The old tables (`section301_scope`, `section301_chapter99`) are untouched.

**Ask ChatGPT to:** write the migration SQL + a corresponding SQLAlchemy ORM class in `src/api/NewTariffEngine/models_ch99.py`.

---

## Phase 2 — Build the LLM extractor

**Deliverable:** `src/api/NewTariffEngine/ingestion/ch99_extractor.py` that takes a PDF path + page range and returns a list of validated `Chapter99Provision` Pydantic objects matching the schema above.

### Approach

1. Use OpenAI's Responses API or Chat Completions with a **strict JSON schema** (structured outputs). Model: `gpt-4o` or newer.
2. For PDF input: use OpenAI's file upload + attach to the API call. GPT-4o reads PDFs natively via `file_id`.
3. Chunk by page (not by provision). Each page is one API call. Return a list of provisions for that page.
4. Validate every row with Pydantic before accepting. If validation fails, retry once with the validator's error message appended to the prompt.
5. Log the raw LLM output alongside the parsed rows for audit.

### The extraction prompt (give this to ChatGPT verbatim)

```
You are a US customs law parser. Extract every Chapter 99 provision from the attached PDF page.

A Chapter 99 provision is a legal rule that adds a tariff on top of the base HTS duty. It is identified by a code like "9903.88.03" or "9903.80.01". Each provision names:
  (1) which HTS codes it applies to (the hs_scope)
  (2) which countries of origin it applies to (origin_scope; use ISO-2 codes)
  (3) the additional duty rate
  (4) effective and (optional) expiration dates
  (5) any exceptions

Return a JSON array matching this schema. Do not invent fields. If a value is not in the source text, use null (or an empty array for list fields).

Rules:
- hs_scope must be a list of HTS codes as they appear in the PDF, with dots. If the provision refers to a whole chapter ("Chapter 72"), set hs_scope_type to "ALL_CHAPTER" and put ["72"] in hs_scope.
- origin_scope: use ISO-2 ("CN" for China, "MX" for Mexico, etc.). Use ["ALL"] if the provision applies regardless of origin.
- rate_type: "AD_VALOREM" for percentages, "SPECIFIC" for per-unit duties, "COMPOUND" for combinations, "FREE" for "Free" or 0%.
- additional_rate: numeric percentage for AD_VALOREM (25.0, not "25%").
- For SPECIFIC or COMPOUND rates, fill specific_rate_json with {"amount": <num>, "unit": "<unit>", "plus_percent": <num_or_null>}.
- effective_date and expires_date must be ISO 8601 (YYYY-MM-DD). If text says "upon publication" or similar, use the PDF revision date.
- legal_description: paste the exact source sentence(s) verbatim.

If a provision has company-specific or product-sub-type exceptions, put them in exceptions_json as:
  {"company_exceptions": [...], "product_exceptions": [...]}

Return ONLY the JSON array. No prose, no explanation.
```

### Pydantic schema (give this to ChatGPT verbatim)

```python
from pydantic import BaseModel, Field, field_validator
from datetime import date
from typing import Literal

class Chapter99Provision(BaseModel):
    chapter99_code: str = Field(pattern=r"^9903\.\d{2}\.\d{2}(\.\d{2})?$")
    authority: Literal["SECTION_301", "SECTION_232", "SECTION_201", "RECIPROCAL", "OTHER"]
    hs_scope: list[str]
    hs_scope_type: Literal["LIST", "RANGE", "ALL_CHAPTER"]
    origin_scope: list[str]
    additional_rate: float | None
    rate_type: Literal["AD_VALOREM", "SPECIFIC", "COMPOUND", "FREE"]
    specific_rate_json: dict | None = None
    effective_date: date
    expires_date: date | None = None
    exceptions_json: dict | None = None
    legal_description: str
    source_pdf: str
    source_page: int

    @field_validator("additional_rate")
    @classmethod
    def rate_sane(cls, v):
        if v is not None and (v < 0 or v > 1000):
            raise ValueError(f"rate out of range: {v}")
        return v
```

### Success criteria

- Run against `Chapter 99_2026HTSRev2.pdf` pages 1–5 and get valid, Pydantic-passing JSON.
- Manually spot-check 10 extracted provisions against the PDF text. Legal description must match verbatim.
- If any provision fails validation, the extractor logs the raw LLM output to `extraction_failures/` and continues.

---

## Phase 3 — Ingestion pipeline

**Deliverable:** `src/api/NewTariffEngine/ingestion/ch99_ingest.py` that:
1. Takes a PDF path.
2. Runs the extractor on all pages.
3. Compares each row against existing `chapter99_provisions` rows (by `chapter99_code + effective_date`).
4. Produces a changelog: `[added], [modified], [unchanged], [missing_in_new]`.
5. Upserts added/modified rows to the DB.
6. Does NOT auto-delete missing rows — flags them for human review.

### Change detection logic

- **Primary key for dedup:** `(chapter99_code, effective_date)`.
- **Added:** in new PDF, not in DB.
- **Modified:** same `(chapter99_code, effective_date)` in both, but `hs_scope` or `additional_rate` or `exceptions_json` differs.
- **Unchanged:** identical.
- **Missing in new:** in DB with `expires_date IS NULL`, but not in new PDF → flag for review (may indicate repeal, or may indicate incomplete PDF).

### Output

A JSON changelog file: `ingestion_runs/<timestamp>_changelog.json` with:
```json
{
  "pdf": "Chapter 99_2026HTSRev2.pdf",
  "run_at": "2026-10-12T15:30:00Z",
  "added": [...],
  "modified": [...],
  "flagged_missing": [...],
  "stats": {"total_extracted": 142, "added": 5, "modified": 2}
}
```

**Success criteria:** First run against `Chapter 99_2026HTSRev2.pdf` yields a changelog where every provision is in `added` (empty DB), and re-running against the same PDF yields all `unchanged`.

---

## Phase 4 — Engine update

**Deliverable:** Updated `src/api/NewTariffEngine/engine.py` with one new function that queries the generalized table.

```python
def get_applicable_chapter99_duties(
    hs_code: str,
    origin_country: str,
    on_date: date | None = None,
) -> list[dict]:
    """
    Returns ALL Chapter 99 provisions that apply to this HS code + origin on this date.
    Each returned dict has: chapter99_code, authority, additional_rate, rate_type, legal_description, source_pdf.
    """
```

Query logic:
- `on_date` defaults to today.
- Match where `hs_scope && [hs_code, hs_code[:8], hs_code[:6], hs_code[:4], hs_code[:2]]` (array overlap at any granularity).
- Match where `origin_scope && [origin_country, "ALL"]`.
- Match where `effective_date <= on_date` AND (`expires_date IS NULL` OR `expires_date > on_date`).

### Backward compat

Keep `is_subject_to_section301()` and `get_section301_duty()` as thin wrappers that call `get_applicable_chapter99_duties()` and filter to `authority = "SECTION_301"`. Nothing in the frontend breaks.

**Success criteria:**
- A test PO with HS `8471.30.01.60` and origin `CN` returns at least one Section 301 provision via the new function.
- The old `is_subject_to_section301()` returns the same boolean as before for 20 sampled PO rows.

---

## Phase 5 — Verification & cutover

**Deliverable:** A comparison script `src/api/NewTariffEngine/ingestion/verify_cutover.py` that runs 100 known-good PO calculations through both the old code path and the new one and reports:
- Identical results count.
- Discrepancies (with HS, origin, old result, new result).

If discrepancies > 0, do not switch over. Diagnose each one. Common causes:
- LLM missed an exception clause.
- Date range mismatch (old scripts had no date filtering).
- HS scope granularity mismatch (old table stored 8-digit, new stores whatever the PDF said).

### Rollback plan

- `section301_scope` and `section301_chapter99` are untouched. The old functions still work.
- To revert: set an env var `USE_LEGACY_SECTION301=true` in the engine, wrap the new function to fall back to the legacy query when set.

---

## File map (what gets added vs. untouched)

**New files:**
```
src/api/NewTariffEngine/models_ch99.py
src/api/NewTariffEngine/migrations/001_create_chapter99_provisions.sql
src/api/NewTariffEngine/ingestion/__init__.py
src/api/NewTariffEngine/ingestion/ch99_extractor.py
src/api/NewTariffEngine/ingestion/ch99_ingest.py
src/api/NewTariffEngine/ingestion/verify_cutover.py
```

**Modified:**
- `src/api/NewTariffEngine/engine.py` — add `get_applicable_chapter99_duties()`, make existing functions thin wrappers.

**Untouched:**
- `tariffs_basic_data` (base HTS data).
- All frontend files.
- `extract_9903.88.py`, `get_sections_301.py`, `IngestSection301.py` — kept for reference / rollback.
- Old tables `section301_scope`, `section301_chapter99`.

---

## How to use this with ChatGPT

1. **Open a fresh ChatGPT chat.** Paste the "Context" section. Say: "Confirm you understand."
2. **For each phase**, paste that phase's content and say: "Produce the deliverable. Ask me for anything you need."
3. **Before running SQL migrations or `ch99_ingest.py` against the real DB,** test on a scratch Postgres. The ingest script does writes.
4. **Keep a human in the loop for the first 3 ingestion runs.** Spot-check 20 rows per run against the source PDF. Set `reviewed_by` once you've signed off.
5. **Store `OPENAI_API_KEY` in the env ChatGPT runs** — if you're having ChatGPT generate code, it still needs the key to execute the extractor. (ChatGPT itself won't call the OpenAI API from the chat — it writes code you run.)

## Rough cost estimate

- GPT-4o PDF extraction: ~$0.05–0.15 per page depending on content density.
- `Chapter 99_2026HTSRev2.pdf` is likely 100–300 pages → one full ingest run costs $5–45.
- Re-ingest on quarterly revisions → ~$100–200/year total.
- Compare to the manual process you've been running: unlimited time savings per revision.

## When this is done

- Any Chapter 99 provision from any trade authority (Section 301, 232, 201, reciprocal) is parseable from PDF with one script run.
- `engine.py` returns all applicable surcharges deterministically for any `(hs, origin, date)` tuple.
- A changelog tells you exactly what changed between USITC revisions.
- The hardcoded `{9903.88.01, 9903.88.02, 9903.88.03, 9903.88.15}` set in `extract_9903.88.py` is history.
