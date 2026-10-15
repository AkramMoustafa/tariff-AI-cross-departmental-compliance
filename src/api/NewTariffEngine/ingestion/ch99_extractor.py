"""
Chapter 99 PDF extractor (Phase 2).

Takes a Chapter 99 PDF (e.g. USITC Chapter 99 revisions, USTR Section 301 lists)
and returns a list of validated Chapter99Provision objects per page, using
GPT-4o with OpenAI's structured outputs.

Design:
  - Split the source PDF per page -> upload each page as a mini PDF to the
    OpenAI Files API -> ask gpt-4o to return a Chapter99Page object -> re-validate
    with Pydantic -> delete the uploaded file.
  - Per-page granularity keeps failures localized (one bad page doesn't lose
    the rest) and keeps each prompt small enough that strict mode is reliable.
  - Model is a parameter; default is gpt-4o. Escalate harder pages to gpt-5
    without touching the pipeline.
  - Validation failures and API errors are logged to extraction_failures/
    with the raw LLM response for audit.

The extractor does NOT write to Postgres. That is Phase 3.

CLI:
    python -m src.api.NewTariffEngine.ingestion.ch99_extractor <pdf_path> \\
        [--start PAGE] [--end PAGE] [--model gpt-4o] [--out out.json]
"""
from __future__ import annotations

import argparse
import io
import json
import logging
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Callable, TypeVar

from PyPDF2 import PdfReader, PdfWriter
from openai import (
    OpenAI,
    APIConnectionError,
    APITimeoutError,
    InternalServerError,
    RateLimitError,
)
from pydantic import ValidationError

from src.api.NewTariffEngine.ingestion.ch99_schemas import (
    Chapter99Page,
    Chapter99Provision,
)

log = logging.getLogger(__name__)

DEFAULT_MODEL = "gpt-4o"
FAILURES_DIR = Path("extraction_failures")

# Transient failures we retry (vs. 4xx errors, which indicate a real problem).
RETRY_ERRORS: tuple[type[Exception], ...] = (
    APIConnectionError,
    APITimeoutError,
    InternalServerError,
    RateLimitError,
)
MAX_RETRIES = 3
BACKOFF_BASE_SECONDS = 2.0

T = TypeVar("T")


def _retry(fn: Callable[[], T], *, label: str, max_retries: int = MAX_RETRIES) -> T:
    """
    Run `fn` with exponential backoff retry on transient OpenAI errors.
    Logs each retry so the operator can tell network blips from content errors.
    """
    for attempt in range(1, max_retries + 1):
        try:
            return fn()
        except RETRY_ERRORS as exc:
            if attempt == max_retries:
                raise
            delay = BACKOFF_BASE_SECONDS ** attempt
            log.warning(
                "%s: transient %s on attempt %d/%d; retrying in %.1fs",
                label, type(exc).__name__, attempt, max_retries, delay,
            )
            time.sleep(delay)
    # unreachable; the final attempt either returns or raises
    raise RuntimeError("unreachable")

# ─────────────────────────────────────────────────────────────────────────────
# Prompt — verbatim from docs/tariffs/chapter99-ingestion-plan.md
# ─────────────────────────────────────────────────────────────────────────────

SYSTEM_PROMPT = """\
You are a US customs law parser. Extract every Chapter 99 provision from the attached PDF page.

A Chapter 99 provision is a legal rule that adds a tariff on top of the base HTS duty. It is identified by a code like "9903.88.03" or "9903.01.01". Each provision names:
  (1) which HTS codes it applies to (the hs_scope)
  (2) which countries of origin it applies to (origin_scope; use ISO-2 codes)
  (3) the additional duty rate
  (4) effective and (optional) expiration dates
  (5) any exceptions

Return a Chapter99Page object. Do not invent fields. If a value is not in the source text, use null (or an empty array for list fields).

== chapter99_code (REQUIRED, no shortcuts) ==
- Must be the COMPLETE code as it appears in the PDF, in dotted form, e.g. "9903.88.03", "9903.01.25", "9903.80.01".
- Never truncate to a parent like "9903.88" or "9903". If you cannot find the full code on the page, skip the provision entirely — do NOT emit a half-code.
- Pattern it must match: ^9903\\.\\d{2}\\.\\d{2}(\\.\\d{2})?$

== hs_scope rules (READ CAREFULLY) ==
- hs_scope is the set of UNDERLYING base HTS codes (Chapters 1-97) that this provision affects. It is NEVER the Chapter 99 code itself.
- hs_scope MUST contain at least one element. Never return []. If you cannot determine any HS scope, skip the provision instead of emitting an empty list.
- If the provision applies to "all products of <country>" without restricting by HTS code (except for named exclusions), set hs_scope = ["ALL"] and hs_scope_type = "ALL". The named exclusions belong in exceptions_json.product_exceptions, NOT in hs_scope.
- If the provision applies to an entire HS chapter (e.g., "all articles of Chapter 72"), set hs_scope = ["72"] and hs_scope_type = "ALL_CHAPTER".
- If the provision lists specific HTS codes (even partial, like "8471.30" or "8471.30.01.00"), set hs_scope = [that list, with dots as in the PDF] and hs_scope_type = "LIST".
- If the provision describes a numeric range of HS codes, set hs_scope = ["8471.00-8471.99"] and hs_scope_type = "RANGE".

== authority classification ==
Classify by LEGAL TEXT first, then fall back to code prefix:

Legal-text signals (strongest — use these if present):
- "Section 301" / "USTR" / "Trade Representative" / "List 1/2/3/4A" -> "SECTION_301"
- "Section 232" / "steel" / "aluminum" / "automobile parts" / "copper"
    + "national security" or "Proclamation" by President -> "SECTION_232"
- "Section 201" / "safeguard" / "serious injury" -> "SECTION_201"
- "IEEPA" / "International Emergency Economic Powers Act"
    / "national emergency" / "reciprocal tariff" / "fentanyl" -> "IEEPA"

Code-prefix fallback (if legal text is ambiguous):
- 9903.88.xx                               -> "SECTION_301"
- 9903.76.xx, 9903.80.xx, 9903.81.xx,
  9903.82.xx, 9903.85.xx                   -> "SECTION_232"  (steel/aluminum/autos derivatives)
- 9903.74.xx, 9903.78.xx, 9903.79.xx       -> "SECTION_232"  (2025 copper proclamation)
- 9903.01.xx, 9903.02.xx, 9903.03.xx,
  9903.04.xx, 9903.05.xx, 9903.06.xx,
  9903.07.xx, 9903.08.xx                   -> "IEEPA"        (reciprocal / fentanyl / national emergency)
- 9903.90.xx through 9903.99.xx            -> "SECTION_201"  (safeguards)
- anything else you genuinely cannot classify -> "OTHER"

Rules:
- Do NOT guess SECTION_301 just because origin is China. Many non-301 duties also apply to China.
- Do NOT classify a provision as OTHER if either the legal text OR the code prefix clearly indicates an authority.
- "OTHER" should be rare — reserve for provisions whose legal basis is genuinely ambiguous.

== origin_scope ==
- Use ISO-2 ("CN" for China, "MX" for Mexico, "HK" for Hong Kong, "CA" for Canada, etc.).
- Use ["ALL"] if the provision applies regardless of origin.

== rate_type and additional_rate ==
- "AD_VALOREM" for percentages. additional_rate = numeric percent (25.0, not "25%").
- "SPECIFIC" for per-unit duties. Fill specific_rate_json = {"amount": <num>, "unit": "<unit>", "plus_percent": null}.
- "COMPOUND" for percentage + per-unit together. Fill specific_rate_json = {"amount": <num>, "unit": "<unit>", "plus_percent": <num>}.
- "FREE" if the provision explicitly says "Free" OR if the provision defines an exclusion/exemption with no additional rate of its own. In this case set additional_rate = 0.0 (NOT null).
- Only use additional_rate = null if the rate is genuinely unstated AND the provision is not a FREE exemption.

== dates (effective_date is REQUIRED) ==
- effective_date MUST be a valid ISO 8601 string (YYYY-MM-DD). Never emit an empty string.
- If the page states an explicit date ("effective March 4, 2025"), use that: "2025-03-04".
- If the text says "upon publication", "upon the date of this notice", or no date is given at all, fall back to "2026-01-01" (the PDF revision floor). Never emit "".
- expires_date must also be YYYY-MM-DD, or null if no expiration is given. Never emit "" for expires_date — use null.

== exceptions_json ==
- company_exceptions: list of specific companies named as exempt.
- product_exceptions: list of other 9903.xx codes, other HS codes, product descriptions, or usage categories that are explicitly carved out (e.g., "goods entered under subheading 9802.00.80", "products for personal use", "products described in 9903.01.02").

== legal_description ==
- Paste the exact source sentence(s) verbatim. Do NOT paraphrase. Preserve the legal wording.

If the page contains no Chapter 99 provisions (table of contents, index, boilerplate), return an empty list.
"""


# ─────────────────────────────────────────────────────────────────────────────
# Core extraction
# ─────────────────────────────────────────────────────────────────────────────

def _single_page_pdf_bytes(reader: PdfReader, page_index: int) -> bytes:
    """Return a byte buffer containing just one page of the source PDF."""
    writer = PdfWriter()
    writer.add_page(reader.pages[page_index])
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def extract_page(
    pdf_path: str | os.PathLike,
    page_index: int,
    client: OpenAI,
    model: str = DEFAULT_MODEL,
) -> list[Chapter99Provision]:
    """
    Extract Chapter 99 provisions from a single page.

    Args:
        pdf_path: path to source PDF.
        page_index: zero-based page index.
        client: an initialized OpenAI client.
        model: OpenAI model name. gpt-4o is the default; escalate on hard pages.

    Returns:
        A list of validated Chapter99Provision objects (possibly empty).

    Raises:
        FileNotFoundError, ValidationError, openai.OpenAIError.
    """
    pdf_path = Path(pdf_path)
    reader = PdfReader(str(pdf_path))

    if page_index < 0 or page_index >= len(reader.pages):
        raise IndexError(f"page {page_index} out of range (0..{len(reader.pages) - 1})")

    page_pdf = _single_page_pdf_bytes(reader, page_index)
    page_num = page_index + 1  # human-readable

    file = _retry(
        lambda: client.files.create(
            file=(f"{pdf_path.stem}_p{page_num}.pdf", page_pdf, "application/pdf"),
            purpose="user_data",
        ),
        label=f"files.create p{page_num}",
    )

    try:
        completion = _retry(
            lambda: client.chat.completions.parse(
                model=model,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": [
                            {"type": "file", "file": {"file_id": file.id}},
                            {
                                "type": "text",
                                "text": (
                                    f"Extract Chapter 99 provisions from page {page_num} "
                                    f"of {pdf_path.name}."
                                ),
                            },
                        ],
                    },
                ],
                response_format=Chapter99Page,
            ),
            label=f"chat.completions.parse p{page_num}",
        )

        page = completion.choices[0].message.parsed
        if page is None:
            raise RuntimeError("LLM returned no parsed content")

        return [
            Chapter99Provision.from_raw(raw, source_pdf=pdf_path.name, source_page=page_num)
            for raw in page.provisions
        ]
    finally:
        _best_effort_delete(client, file.id)


def extract_pdf(
    pdf_path: str | os.PathLike,
    page_range: range | None = None,
    model: str = DEFAULT_MODEL,
    failures_dir: str | os.PathLike = FAILURES_DIR,
    client: OpenAI | None = None,
) -> list[Chapter99Provision]:
    """
    Extract every Chapter 99 provision from a PDF (or a page subrange).

    Args:
        pdf_path:    path to source PDF.
        page_range:  zero-based range of pages to process. None -> all pages.
        model:       OpenAI model name.
        failures_dir: directory where per-page failures get a JSON file.
        client:      optional pre-built OpenAI client (useful for tests).

    Returns:
        All validated Chapter99Provision objects across all pages. Pages that
        failed are skipped and logged; the whole run does not abort.
    """
    pdf_path = Path(pdf_path)
    reader = PdfReader(str(pdf_path))
    total = len(reader.pages)

    if page_range is None:
        page_range = range(total)

    client = client or OpenAI()
    out: list[Chapter99Provision] = []

    for page_index in page_range:
        if page_index < 0 or page_index >= total:
            log.warning("page %d out of range (total %d); skipping", page_index, total)
            continue
        page_num = page_index + 1
        try:
            provisions = extract_page(pdf_path, page_index, client, model=model)
            out.extend(provisions)
            log.info("page %d: %d provisions", page_num, len(provisions))
        except (ValidationError, Exception) as exc:  # broad: we never want a page to kill the run
            log.error("page %d failed: %s", page_num, exc)
            _log_failure(failures_dir, pdf_path, page_num, exc)

    return out


# ─────────────────────────────────────────────────────────────────────────────
# Failure logging
# ─────────────────────────────────────────────────────────────────────────────

def _log_failure(
    failures_dir: str | os.PathLike,
    pdf_path: Path,
    page_num: int,
    exc: Exception,
) -> None:
    """Write a JSON record for a failed page so we can audit it later."""
    failures_dir = Path(failures_dir)
    failures_dir.mkdir(parents=True, exist_ok=True)

    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = failures_dir / f"{pdf_path.stem}_p{page_num}_{ts}.json"

    out_path.write_text(
        json.dumps(
            {
                "pdf": str(pdf_path),
                "page": page_num,
                "error_type": type(exc).__name__,
                "error": str(exc),
            },
            indent=2,
            default=str,
        ),
        encoding="utf-8",
    )


def _best_effort_delete(client: OpenAI, file_id: str) -> None:
    try:
        client.files.delete(file_id)
    except Exception as exc:
        log.warning("failed to delete uploaded file %s: %s", file_id, exc)


# ─────────────────────────────────────────────────────────────────────────────
# CLI
# ─────────────────────────────────────────────────────────────────────────────

def _parse_args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Extract Chapter 99 provisions from a USITC/USTR PDF via GPT-4o."
    )
    p.add_argument("pdf_path", help="Path to the source PDF.")
    p.add_argument("--start", type=int, default=None,
                   help="1-indexed first page to process (default: 1).")
    p.add_argument("--end", type=int, default=None,
                   help="1-indexed last page to process, inclusive (default: last).")
    p.add_argument("--model", default=DEFAULT_MODEL,
                   help=f"OpenAI model (default: {DEFAULT_MODEL}).")
    p.add_argument("--out", default=None,
                   help="Write extracted provisions as JSON to this path. Default: stdout.")
    p.add_argument("--failures-dir", default=str(FAILURES_DIR),
                   help=f"Where to write per-page failure JSON (default: {FAILURES_DIR}).")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    args = _parse_args(argv or sys.argv[1:])

    reader = PdfReader(args.pdf_path)
    total = len(reader.pages)
    start = (args.start - 1) if args.start else 0
    end = args.end if args.end else total
    page_range = range(start, end)

    log.info(
        "extracting %s pages %d..%d via %s",
        args.pdf_path, start + 1, end, args.model,
    )

    provisions = extract_pdf(
        pdf_path=args.pdf_path,
        page_range=page_range,
        model=args.model,
        failures_dir=args.failures_dir,
    )

    log.info("extracted %d provisions total", len(provisions))

    payload = [p.model_dump(mode="json") for p in provisions]
    if args.out:
        Path(args.out).write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
        log.info("wrote %s", args.out)
    else:
        print(json.dumps(payload, indent=2, default=str))

    return 0


if __name__ == "__main__":
    sys.exit(main())
