"""
U.S. note HS-scope extractor for Chapter 99.

The problem this solves:
  Many Chapter 99 provisions store hs_scope=['ALL'] because their actual HS
  list lives inside a U.S. note cross-reference (e.g. "classified in the
  subheadings enumerated in U.S. note 20(b) to subchapter III"). Without the
  note's HS list, query-time matching over-reports — Section 301 List 1 would
  "match" everything from China instead of its ~800 covered HS codes.

Pipeline:
  1. Find candidate note pages — pages whose text contains both U.S. note
     subsection markers like "(b)" and HS-code columns.
  2. For each candidate page, call GPT-4o:
       "Identify which chapter99_code's HS list this page is showing, and
        return every HS code visible."
  3. Validate HS codes with a strict regex (reject garbage).
  4. Emit (chapter99_code, hs_code, source_pages, source_note) rows.

Output JSON shape:
  [
    {
      "chapter99_code": "9903.88.01",
      "hs_code": "8471.30.01",
      "source_note": "20(b)",
      "source_pdf": "Chapter 99_2026HTSRev21.pdf",
      "source_pages": [254],
      "extracted_by": "llm"
    },
    ...
  ]
"""
from __future__ import annotations

import argparse
import io
import json
import logging
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Literal

from PyPDF2 import PdfReader, PdfWriter
from openai import OpenAI
from pydantic import BaseModel, Field, field_validator

from src.api.NewTariffEngine.ingestion.ch99_extractor import (
    DEFAULT_MODEL,
    _retry,
    _best_effort_delete,
)

log = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────────────────────
# Finder — pages that MIGHT be U.S. note HS lists
# ─────────────────────────────────────────────────────────────────────────────

# Dense HS-code columns look like "7403.29.01 7403.22.00 7403.21.00".
HS_CODE_PATTERN = re.compile(r"\b\d{4}\.\d{2}(?:\.\d{2})?(?:\.\d{2})?\b")

# "20(b)" or "(xxiii)" style subsection markers — Chapter 99 notes use both.
SUBSECTION_PATTERN = re.compile(r"\b\(([a-z]{1,4}|i{1,3}v?|v?i{1,3}|ix|x{1,3})\)\b")

# A full chapter 99 reference inside a note typically looks like
# "heading 9903.88.01" or "heading 9903.01.25".
CH99_REF_PATTERN = re.compile(r"heading 9903\.\d{2}\.\d{2}(?:\.\d{2})?", re.IGNORECASE)


def _normalize(text: str) -> str:
    text = text.replace("–", "-").replace("—", "-").replace("�", "-")
    return re.sub(r"\s+", " ", text)


def find_candidate_pages(pdf_path: str | Path) -> list[int]:
    """
    1-indexed page numbers that look like U.S. note HS lists:
      - at least 10 HS codes visible (dense list)
      - at least one chapter99 reference nearby (identifies which provision)
    """
    reader = PdfReader(str(pdf_path))
    out: list[int] = []
    for idx, page in enumerate(reader.pages):
        try:
            text = _normalize(page.extract_text() or "")
        except Exception:
            continue
        hs_matches = HS_CODE_PATTERN.findall(text)
        if len(hs_matches) < 10:
            continue
        if not CH99_REF_PATTERN.search(text):
            continue
        out.append(idx + 1)
    return out


# ─────────────────────────────────────────────────────────────────────────────
# LLM response schema
# ─────────────────────────────────────────────────────────────────────────────

HS_CODE_RE = r"^\d{4}(\.\d{2}){0,3}$"


class NoteScopeEntry(BaseModel):
    """A single (chapter99_code, hs_code) pair extracted from a note page."""
    chapter99_code: str = Field(pattern=r"^9903\.\d{2}\.\d{2}(\.\d{2})?$")
    hs_code: str = Field(pattern=HS_CODE_RE)
    source_note: str | None = None   # e.g. "20(b)" if the LLM can identify it

    @field_validator("hs_code")
    @classmethod
    def _dedot(cls, v: str) -> str:
        return v.strip()


class NoteScopePage(BaseModel):
    """Wrapper so OpenAI structured outputs can return a list."""
    entries: list[NoteScopeEntry]


# ─────────────────────────────────────────────────────────────────────────────
# LLM extraction
# ─────────────────────────────────────────────────────────────────────────────

SYSTEM_PROMPT = """\
You are extracting HS-code scope lists from U.S. notes to subchapter III of HTS Chapter 99.

These pages contain structured lists where each U.S. note subsection names a Chapter 99 provision (e.g. "heading 9903.88.01") and then lists the base-HS codes that fall under that provision.

For every HS code visible on this page, return:
  chapter99_code: the 9903.XX.YY code whose subsection this HS code is listed under.
  hs_code:        the base HS code exactly as it appears (with dots, 4-10 digits).
  source_note:    the U.S. note subsection label if identifiable, e.g. "20(b)" or "21(a)". Null if unclear.

Rules:
- Only emit HS codes you actually see in the text. Do NOT invent codes from training knowledge.
- If a subsection header on this page says "(b) As provided in heading 9903.88.03 ..." then the HS codes AFTER that marker belong to 9903.88.03, until the next "(c)" / "(d)" / etc. marker.
- If the current subsection started on a prior page and only continues here (no header on this page), use the chapter99 code that appears most recently in the page text or null if unclear. Prefer to attribute to the explicit code on the page.
- Return an empty list if the page is boilerplate, a table of contents, or has no identifiable HS list.
"""


def _single_page_pdf_bytes(reader: PdfReader, page_index: int) -> bytes:
    writer = PdfWriter()
    writer.add_page(reader.pages[page_index])
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def extract_page(
    pdf_path: str | Path,
    page_num: int,  # 1-indexed
    client: OpenAI,
    model: str = DEFAULT_MODEL,
) -> list[NoteScopeEntry]:
    """Extract (chapter99_code, hs_code) pairs from a single note page."""
    pdf_path = Path(pdf_path)
    reader = PdfReader(str(pdf_path))
    page_pdf = _single_page_pdf_bytes(reader, page_num - 1)

    file = _retry(
        lambda: client.files.create(
            file=(f"{pdf_path.stem}_p{page_num}.pdf", page_pdf, "application/pdf"),
            purpose="user_data",
        ),
        label=f"files.create note p{page_num}",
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
                            {"type": "text", "text": (
                                f"Extract HS-code scope entries from page {page_num} "
                                f"of {pdf_path.name}."
                            )},
                        ],
                    },
                ],
                response_format=NoteScopePage,
            ),
            label=f"chat.completions.parse note p{page_num}",
        )
        parsed = completion.choices[0].message.parsed
        return parsed.entries if parsed else []
    finally:
        _best_effort_delete(client, file.id)


def extract_pages(
    pdf_path: str | Path,
    pages: list[int],
    *,
    model: str = DEFAULT_MODEL,
    failures_dir: str | Path = "extraction_failures_notes",
    client: OpenAI | None = None,
) -> list[dict]:
    """Run the extractor across a list of pages. Returns the full enriched row list."""
    pdf_path = Path(pdf_path)
    client = client or OpenAI()
    out: list[dict] = []
    for p in pages:
        try:
            entries = extract_page(pdf_path, p, client, model=model)
            for e in entries:
                out.append({
                    "chapter99_code": e.chapter99_code,
                    "hs_code": e.hs_code,
                    "source_note": e.source_note,
                    "source_pdf": pdf_path.name,
                    "source_pages": [p],
                    "extracted_by": "llm",
                })
            log.info("page %d: %d entries", p, len(entries))
        except Exception as exc:
            log.error("page %d failed: %s", p, exc)
            _log_failure(failures_dir, pdf_path, p, exc)
    return out


def _log_failure(failures_dir, pdf_path, page_num, exc):
    failures_dir = Path(failures_dir)
    failures_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    out = failures_dir / f"{pdf_path.stem}_p{page_num}_{ts}.json"
    out.write_text(json.dumps({
        "pdf": str(pdf_path), "page": page_num,
        "error_type": type(exc).__name__, "error": str(exc),
    }, indent=2))


# ─────────────────────────────────────────────────────────────────────────────
# CLI
# ─────────────────────────────────────────────────────────────────────────────

def _parse_args(argv):
    p = argparse.ArgumentParser(description="Extract U.S. note HS-scope lists from a Chapter 99 PDF.")
    p.add_argument("pdf_path")
    p.add_argument("--pages", default=None,
                   help="Comma-separated 1-indexed pages (default: auto-detect candidate pages).")
    p.add_argument("--model", default=DEFAULT_MODEL)
    p.add_argument("--out", default=None,
                   help="Output JSON path (default: ch99_notes_<stem>.json).")
    p.add_argument("--find-only", action="store_true",
                   help="Just print candidate page numbers, no LLM calls.")
    return p.parse_args(argv)


def main(argv=None):
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    args = _parse_args(argv or sys.argv[1:])

    if args.pages:
        pages = [int(x) for x in args.pages.split(",") if x.strip()]
    else:
        pages = find_candidate_pages(args.pdf_path)
        log.info("auto-detected %d candidate pages", len(pages))

    if args.find_only:
        print(json.dumps(pages))
        return 0

    entries = extract_pages(args.pdf_path, pages, model=args.model)
    out_path = Path(args.out) if args.out else Path(f"ch99_notes_{Path(args.pdf_path).stem}.json")
    out_path.write_text(json.dumps(entries, indent=2, default=str), encoding="utf-8")
    log.info("wrote %d entries to %s", len(entries), out_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
