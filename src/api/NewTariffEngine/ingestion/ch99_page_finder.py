"""
Chapter 99 definitional-page finder.

The USITC Chapter 99 PDF mixes two kinds of pages:
  1. DEFINITIONAL pages — contain actual provision text like
     "For the purposes of heading 9903.XX.YY, products of X shall be subject
     to an additional NN% ad valorem rate of duty..."
  2. CONTINUATION pages — just long lists of HTS codes that belong to a
     provision defined earlier. No definitional language.

If we feed continuation pages to the LLM, it hallucinates by inventing
provision text from its training-data knowledge of recognized codes.
This filter identifies the definitional pages so we only extract from those.

Heuristic: a page is definitional iff it (a) mentions at least one Chapter 99
code AND (b) contains at least one phrase from a vetted list of definitional
openings used in HTS legal text.

CLI:
    python -m src.api.NewTariffEngine.ingestion.ch99_page_finder <pdf_path>
       [--out pages.json]        write 1-indexed page numbers to JSON
       [--verbose]                also dump the matching text snippet per page
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

from PyPDF2 import PdfReader

# Any Chapter 99 code (full form 9903.XX.YY or 9903.XX.YY.ZZ).
CODE_PATTERN = re.compile(r"9903\.\d{2}\.\d{2}(?:\.\d{2})?")

# Phrases that reliably indicate a page is DEFINING a Chapter 99 provision.
# Taken from actual USITC HTS legal boilerplate observed in Chapter 99.
# USITC PDFs occasionally break words with spaces ("pro vided"), so patterns
# allow optional whitespace inside words where needed.
DEFINITIONAL_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"[Ff]or the purposes of heading 9903", re.IGNORECASE),
    re.compile(r"[Aa]s pro ?vided in heading 9903", re.IGNORECASE),
    re.compile(r"heading 9903\.\d{2}\.\d{2}[^.]{0,200}applies to", re.IGNORECASE),
    re.compile(r"[Aa]rticles the product of [A-Z]", re.IGNORECASE),
    re.compile(r"products of [A-Z][a-z]+[^.]{0,300}additional[^.]{0,50}duty",
               re.IGNORECASE | re.DOTALL),
    re.compile(r"shall be subject to an additional", re.IGNORECASE),
    re.compile(r"[Hh]eading 9903\.\d{2}\.\d{2}[^.]{0,100}provides", re.IGNORECASE),
    re.compile(r"[Hh]eading 9903\.\d{2}\.\d{2}[^.]{0,100}imposes", re.IGNORECASE),
]


def _normalize(text: str) -> str:
    """
    Collapse the junk USITC PDF extraction introduces: unicode replacements,
    stray whitespace, so phrase matching is reliable.
    """
    text = text.replace("–", "-").replace("—", "-").replace("�", "-")
    text = re.sub(r"\s+", " ", text)
    return text


def _matched_phrase(text: str) -> str | None:
    """Return the first matched definitional phrase (snippet) or None."""
    for pat in DEFINITIONAL_PATTERNS:
        m = pat.search(text)
        if m:
            # 80-char window around the match for human review
            start = max(0, m.start() - 10)
            end = min(len(text), m.end() + 40)
            return text[start:end]
    return None


def find_definitional_pages(
    pdf_path: str | Path,
    *,
    verbose: bool = False,
) -> list[dict]:
    """
    Scan the PDF and return a list of {page, snippet} dicts for pages that
    look definitional. Page numbers are 1-indexed to match CLI usage.
    """
    reader = PdfReader(str(pdf_path))
    out: list[dict] = []

    for idx, page in enumerate(reader.pages):
        page_num = idx + 1
        try:
            raw = page.extract_text() or ""
        except Exception as exc:  # malformed page shouldn't kill the scan
            if verbose:
                print(f"page {page_num}: extract_text failed: {exc}", file=sys.stderr)
            continue
        text = _normalize(raw)

        # Must mention a Chapter 99 code at all.
        if not CODE_PATTERN.search(text):
            continue

        snippet = _matched_phrase(text)
        if snippet is None:
            continue

        out.append({"page": page_num, "snippet": snippet.strip()})

    return out


# ─────────────────────────────────────────────────────────────────────────────
# CLI
# ─────────────────────────────────────────────────────────────────────────────

def _parse_args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Find pages in a Chapter 99 PDF that contain actual provision definitions."
    )
    p.add_argument("pdf_path")
    p.add_argument("--out", default=None,
                   help="Write results as JSON to this path (array of {page, snippet}).")
    p.add_argument("--verbose", action="store_true",
                   help="Print each matched page's snippet to stdout.")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = _parse_args(argv or sys.argv[1:])
    results = find_definitional_pages(args.pdf_path, verbose=args.verbose)

    print(f"found {len(results)} definitional pages", file=sys.stderr)

    if args.verbose:
        for r in results:
            print(f"page {r['page']:4d}  | {r['snippet']}")

    if args.out:
        Path(args.out).write_text(
            json.dumps(results, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        print(f"wrote {args.out}", file=sys.stderr)
    else:
        print(json.dumps(results, indent=2, ensure_ascii=False))

    return 0


if __name__ == "__main__":
    sys.exit(main())
