"""
Chapter 99 extraction post-processor.

Takes raw extractor output (JSON of Chapter99Provision objects, saved before
the schema switch to source_pages + effective_date_source) and enriches it:

  1. For LIST provisions, verify the HS codes against the source page. If
     some codes are missing, scan ±1 adjacent pages and append pages where
     the codes actually live into `source_pages`.
     Why: Chapter 99 often defines a provision on page N and lists its
     HS codes under "subdivision (g) of this note" on page N+1.

  2. Classify effective_date_source:
       "explicit"     — the date was found in the page text.
       "pdf_revision" — the LLM fell back to the PDF revision date floor
                        ("2026-01-01" per our prompt).

No LLM calls. Only PyPDF2 text extraction + string matching.

CLI:
    python -m src.api.NewTariffEngine.ingestion.ch99_postprocess <input.json> \\
        --pdf <path> [--out output.json] [--revision-date 2026-01-01]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from PyPDF2 import PdfReader

# The LLM is prompted to fall back to this value when no explicit date is found.
# Must match the fallback written in ch99_extractor.SYSTEM_PROMPT.
PDF_REVISION_FLOOR = "2026-01-01"

# Min fraction of HS codes that must appear on source_page before we trust it
# alone. Below this, we scan adjacent pages.
HS_MATCH_THRESHOLD = 0.80

ADJACENT_WINDOW = 1  # scan source_page ±1 for missing HS codes


def _normalize(text: str) -> str:
    """Collapse USITC PDF extraction noise so string matching is reliable."""
    text = text.replace("–", "-").replace("—", "-").replace("�", "-")
    return re.sub(r"\s+", " ", text)


def _page_text_cache(reader: PdfReader) -> dict[int, str]:
    """Lazy-initialized cache so we only extract each page once."""
    return {}


def _get_page_text(reader: PdfReader, cache: dict[int, str], page_num: int) -> str:
    """1-indexed page_num; returns normalized text, cached."""
    if page_num in cache:
        return cache[page_num]
    if page_num < 1 or page_num > len(reader.pages):
        cache[page_num] = ""
        return ""
    try:
        raw = reader.pages[page_num - 1].extract_text() or ""
    except Exception:
        raw = ""
    cache[page_num] = _normalize(raw)
    return cache[page_num]


def _code_appears_on(text: str, code: str) -> bool:
    """
    Code match tolerating granularity variance.
    A code like '8471.30.01.60' is considered found if the page contains
    any dotted prefix down to 4 digits.
    """
    for cut in (code, code[:7], code[:6], code[:4]):
        if len(cut) < 4:
            break
        if cut in text:
            return True
    return False


def _resolve_source_pages(
    reader: PdfReader,
    cache: dict[int, str],
    primary_page: int,
    hs_codes: list[str],
    hs_scope_type: str,
) -> list[int]:
    """
    Given a primary definition page and a provision's HS scope, return the list
    of pages (starting with primary) that actually contain the HS codes.
    Non-LIST provisions always return [primary_page] — there's nothing to verify.
    """
    if hs_scope_type != "LIST" or not hs_codes:
        return [primary_page]

    primary_text = _get_page_text(reader, cache, primary_page)
    missing = [c for c in hs_codes if not _code_appears_on(primary_text, c)]

    matched_frac = (len(hs_codes) - len(missing)) / len(hs_codes)
    if matched_frac >= HS_MATCH_THRESHOLD:
        return [primary_page]

    # Scan adjacent pages for the missing codes.
    extra_pages: list[int] = []
    for offset in range(1, ADJACENT_WINDOW + 1):
        for candidate in (primary_page - offset, primary_page + offset):
            if candidate == primary_page or candidate < 1:
                continue
            candidate_text = _get_page_text(reader, cache, candidate)
            if not candidate_text:
                continue
            still_missing = []
            found_on_candidate = False
            for c in missing:
                if _code_appears_on(candidate_text, c):
                    found_on_candidate = True
                else:
                    still_missing.append(c)
            if found_on_candidate:
                extra_pages.append(candidate)
                missing = still_missing

    # Primary page always leads; adjacent pages sorted after.
    return [primary_page] + sorted(set(extra_pages))


def _classify_date_source(effective_date_iso: str, floor: str) -> str:
    """Return the effective_date_source value for a given date string."""
    return "pdf_revision" if effective_date_iso == floor else "explicit"


# ─────────────────────────────────────────────────────────────────────────────
# Public API
# ─────────────────────────────────────────────────────────────────────────────

def postprocess(
    provisions: list[dict],
    pdf_path: str | Path,
    *,
    pdf_revision_floor: str = PDF_REVISION_FLOOR,
) -> tuple[list[dict], dict]:
    """
    Enrich a list of provision dicts and return (enriched, stats).
    `provisions` may use the old shape (`source_page: int`, no
    `effective_date_source`) — the output always uses the new shape.
    """
    reader = PdfReader(str(pdf_path))
    cache: dict[int, str] = {}

    enriched: list[dict] = []
    stats = {
        "total": len(provisions),
        "multi_page": 0,
        "list_with_adjacent": 0,
        "explicit_dates": 0,
        "pdf_revision_dates": 0,
    }

    for p in provisions:
        new = dict(p)  # shallow copy

        # Migrate source_page -> source_pages if needed.
        if "source_pages" not in new:
            primary = new.pop("source_page", None)
            if primary is None:
                raise ValueError(f"provision has no source_page or source_pages: {new.get('chapter99_code')}")
            new["source_pages"] = [int(primary)]

        primary_page = int(new["source_pages"][0])
        resolved = _resolve_source_pages(
            reader, cache,
            primary_page=primary_page,
            hs_codes=new.get("hs_scope", []) or [],
            hs_scope_type=new.get("hs_scope_type", ""),
        )
        new["source_pages"] = resolved
        if len(resolved) > 1:
            stats["multi_page"] += 1
            if new.get("hs_scope_type") == "LIST":
                stats["list_with_adjacent"] += 1

        # Classify date source.
        date_source = _classify_date_source(new.get("effective_date", ""), pdf_revision_floor)
        new["effective_date_source"] = date_source
        if date_source == "explicit":
            stats["explicit_dates"] += 1
        else:
            stats["pdf_revision_dates"] += 1

        enriched.append(new)

    return enriched, stats


# ─────────────────────────────────────────────────────────────────────────────
# CLI
# ─────────────────────────────────────────────────────────────────────────────

def _parse_args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Post-process Chapter 99 extraction JSON (adjacent-page HS resolution + date source)."
    )
    p.add_argument("input_json", help="Path to the extractor's output JSON.")
    p.add_argument("--pdf", required=True, help="Path to the source PDF.")
    p.add_argument("--out", default=None,
                   help="Where to write enriched JSON. Default: <input stem>_v2.json")
    p.add_argument("--revision-date", default=PDF_REVISION_FLOOR,
                   help=f"The PDF-revision fallback date to detect (default: {PDF_REVISION_FLOOR}).")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = _parse_args(argv or sys.argv[1:])
    input_path = Path(args.input_json)
    out_path = Path(args.out) if args.out else input_path.with_name(input_path.stem + "_v2.json")

    provisions = json.loads(input_path.read_text(encoding="utf-8"))
    enriched, stats = postprocess(provisions, args.pdf, pdf_revision_floor=args.revision_date)

    out_path.write_text(json.dumps(enriched, indent=2, default=str), encoding="utf-8")

    print(f"input:  {input_path}  ({stats['total']} provisions)")
    print(f"output: {out_path}")
    print()
    print("stats:")
    print(f"  multi-page source_pages:     {stats['multi_page']} ({stats['list_with_adjacent']} LIST provisions with adjacent HS pages)")
    print(f"  effective_date = explicit:   {stats['explicit_dates']}")
    print(f"  effective_date = pdf_rev:    {stats['pdf_revision_dates']}  (NEEDS HUMAN REVIEW)")

    return 0


if __name__ == "__main__":
    sys.exit(main())
