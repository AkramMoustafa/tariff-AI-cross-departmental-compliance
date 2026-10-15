"""
ch99_ingest.py — Chapter 99 ingestion pipeline (Phase 3).

Takes a post-processed JSON file (output of ch99_postprocess) and:
  1. Loads existing rows from chapter99_provisions.
  2. Diffs by (chapter99_code, effective_date):
       added          — in input, not in DB.
       modified       — same key, different content on any mutable field.
       unchanged      — identical.
       flagged_missing — in DB with no expires_date, but not in the input.
                         Not auto-deleted; flagged for human review (may indicate
                         repeal, or incomplete source PDF).
  3. Writes a changelog to ingestion_runs/<timestamp>_changelog.json.
  4. If --commit, INSERTs added rows and UPDATEs modified rows.

Dry-run is the DEFAULT. Nothing is written to Postgres unless --commit is passed.

The DB URL comes from --db-url or the DATABASE_URL env var.

CLI:
    python -m src.api.NewTariffEngine.ingestion.ch99_ingest <input.json> \\
        [--db-url postgresql://.../db] \\
        [--commit] \\
        [--out-dir ingestion_runs]
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import Session, sessionmaker

from src.api.NewTariffEngine.models_ch99 import (
    Chapter99Provision as DbProvision,
)

log = logging.getLogger(__name__)

# Fields that count as content changes when diffing. id / audit columns excluded.
MUTABLE_FIELDS: tuple[str, ...] = (
    "authority",
    "hs_scope",
    "hs_scope_type",
    "origin_scope",
    "additional_rate",
    "rate_type",
    "specific_rate_json",
    "expires_date",
    "exceptions_json",
    "legal_description",
    "source_pdf",
    "source_pages",
    "effective_date_source",
)


# ─────────────────────────────────────────────────────────────────────────────
# Normalization helpers (so JSON strings vs. ORM objects compare correctly)
# ─────────────────────────────────────────────────────────────────────────────

def _norm_date(v: Any) -> str | None:
    """ISO date string, or None."""
    if v is None:
        return None
    if isinstance(v, (date, datetime)):
        return v.date().isoformat() if isinstance(v, datetime) else v.isoformat()
    return str(v)


def _norm_number(v: Any) -> float | None:
    if v is None:
        return None
    if isinstance(v, Decimal):
        return float(v)
    return float(v)


def _row_to_comparable(row: DbProvision) -> dict:
    """Shape a DB row as a plain dict comparable to a JSON-loaded provision."""
    return {
        "chapter99_code": row.chapter99_code,
        "authority": row.authority,
        "hs_scope": list(row.hs_scope or []),
        "hs_scope_type": row.hs_scope_type,
        "origin_scope": list(row.origin_scope or []),
        "additional_rate": _norm_number(row.additional_rate),
        "rate_type": row.rate_type,
        "specific_rate_json": row.specific_rate_json,
        "effective_date": _norm_date(row.effective_date),
        "effective_date_source": row.effective_date_source,
        "expires_date": _norm_date(row.expires_date),
        "exceptions_json": row.exceptions_json,
        "legal_description": row.legal_description,
        "source_pdf": row.source_pdf,
        "source_pages": list(row.source_pages or []),
    }


def _input_to_comparable(p: dict) -> dict:
    """Shape a JSON-loaded provision as a plain dict comparable to a DB row."""
    return {
        "chapter99_code": p["chapter99_code"],
        "authority": p["authority"],
        "hs_scope": list(p.get("hs_scope") or []),
        "hs_scope_type": p["hs_scope_type"],
        "origin_scope": list(p.get("origin_scope") or []),
        "additional_rate": _norm_number(p.get("additional_rate")),
        "rate_type": p["rate_type"],
        "specific_rate_json": p.get("specific_rate_json"),
        "effective_date": _norm_date(p["effective_date"]),
        "effective_date_source": p.get("effective_date_source", "explicit"),
        "expires_date": _norm_date(p.get("expires_date")),
        "exceptions_json": p.get("exceptions_json"),
        "legal_description": p["legal_description"],
        "source_pdf": p["source_pdf"],
        "source_pages": list(p.get("source_pages") or []),
    }


def _diff_fields(new: dict, existing: dict) -> list[str]:
    """Return list of mutable field names that changed between new and existing."""
    changed: list[str] = []
    for f in MUTABLE_FIELDS:
        if new.get(f) != existing.get(f):
            changed.append(f)
    return changed


# ─────────────────────────────────────────────────────────────────────────────
# Diff engine
# ─────────────────────────────────────────────────────────────────────────────

def _key(code: str, effective_date: str) -> tuple[str, str]:
    return (code, effective_date)


def _dedup_input(new_provisions: list[dict]) -> tuple[dict, list[dict]]:
    """
    Collapse duplicates by (chapter99_code, effective_date). When collisions
    occur, prefer the row with a real additional_rate over 'shell' rows that
    typically come from cross-reference pages (same code mentioned where it's
    not defined). On ties, prefer the earliest source page (usually the
    definition page).

    Returns:
      (new_by_key, duplicates_dropped)
    """
    def preference(p: dict) -> tuple[int, int, int]:
        """Higher is better. (has_rate, has_specific_rate, -primary_page)."""
        has_rate = 1 if p.get("additional_rate") is not None else 0
        has_specific = 1 if p.get("specific_rate_json") else 0
        pages = p.get("source_pages") or [10**9]
        primary = pages[0] if pages else 10**9
        return (has_rate, has_specific, -primary)

    buckets: dict[tuple[str, str], list[dict]] = {}
    for p in new_provisions:
        key = _key(p["chapter99_code"], _norm_date(p["effective_date"]))
        buckets.setdefault(key, []).append(p)

    kept: dict[tuple[str, str], dict] = {}
    dropped: list[dict] = []
    for key, candidates in buckets.items():
        if len(candidates) == 1:
            kept[key] = candidates[0]
            continue
        # Pick best
        ranked = sorted(candidates, key=preference, reverse=True)
        winner = ranked[0]
        kept[key] = winner
        for loser in ranked[1:]:
            dropped.append({
                "chapter99_code": loser["chapter99_code"],
                "effective_date": _norm_date(loser["effective_date"]),
                "winning_pages": winner.get("source_pages", []),
                "winning_rate": winner.get("additional_rate"),
                "dropped_pages": loser.get("source_pages", []),
                "dropped_rate": loser.get("additional_rate"),
                "dropped_origin": loser.get("origin_scope"),
            })
    return kept, dropped


def diff_against_db(session: Session, new_provisions: list[dict]) -> dict:
    """
    Load all existing rows and bucket incoming provisions.

    Returns:
      {
        "added":    [new_dict, ...],
        "modified": [{"new": new_dict, "existing_id": N, "changed_fields": [...]}, ...],
        "unchanged": [new_dict, ...],
        "flagged_missing": [{"id": N, "code": "...", "effective_date": "..."}, ...],
        "duplicates_dropped": [{...}, ...],
      }
    """
    existing_rows = session.query(DbProvision).all()
    existing_by_key = {
        _key(r.chapter99_code, _norm_date(r.effective_date)): r
        for r in existing_rows
    }

    new_by_key, duplicates_dropped = _dedup_input(new_provisions)

    added: list[dict] = []
    modified: list[dict] = []
    unchanged: list[dict] = []

    for key, raw in new_by_key.items():
        existing_row = existing_by_key.get(key)
        if existing_row is None:
            added.append(raw)
            continue
        new_comp = _input_to_comparable(raw)
        existing_comp = _row_to_comparable(existing_row)
        changed = _diff_fields(new_comp, existing_comp)
        if not changed:
            unchanged.append(raw)
        else:
            modified.append({
                "new": raw,
                "existing_id": existing_row.id,
                "changed_fields": changed,
            })

    flagged_missing: list[dict] = []
    for key, row in existing_by_key.items():
        if key in new_by_key:
            continue
        if row.expires_date is not None:
            continue  # already retired; not a concern
        flagged_missing.append({
            "id": row.id,
            "chapter99_code": row.chapter99_code,
            "effective_date": _norm_date(row.effective_date),
            "last_source_pdf": row.source_pdf,
        })

    return {
        "added": added,
        "modified": modified,
        "unchanged": unchanged,
        "flagged_missing": flagged_missing,
        "duplicates_dropped": duplicates_dropped,
    }


# ─────────────────────────────────────────────────────────────────────────────
# Changelog writer
# ─────────────────────────────────────────────────────────────────────────────

def write_changelog(
    out_path: Path,
    *,
    input_path: Path,
    db_url_label: str,
    diff: dict,
    committed: bool,
) -> None:
    """Write the changelog JSON."""
    def summarize(p: dict) -> dict:
        return {
            "chapter99_code": p["chapter99_code"],
            "effective_date": _norm_date(p["effective_date"]),
            "authority": p["authority"],
            "source_pdf": p["source_pdf"],
            "source_pages": p.get("source_pages", []),
        }

    payload = {
        "input": str(input_path),
        "db_url_label": db_url_label,
        "run_at": datetime.now(timezone.utc).isoformat(),
        "committed": committed,
        "stats": {
            "added": len(diff["added"]),
            "modified": len(diff["modified"]),
            "unchanged": len(diff["unchanged"]),
            "flagged_missing": len(diff["flagged_missing"]),
            "duplicates_dropped": len(diff["duplicates_dropped"]),
        },
        "added": [summarize(p) for p in diff["added"]],
        "modified": [
            {
                **summarize(m["new"]),
                "existing_id": m["existing_id"],
                "changed_fields": m["changed_fields"],
            }
            for m in diff["modified"]
        ],
        "flagged_missing": diff["flagged_missing"],
        "duplicates_dropped": diff["duplicates_dropped"],
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")


# ─────────────────────────────────────────────────────────────────────────────
# Commit (write path)
# ─────────────────────────────────────────────────────────────────────────────

def _sanitize(value):
    """
    Strip Postgres-illegal null bytes from any string, recursively through
    dicts and lists. USITC PDFs occasionally embed \\u0000 (e.g. "315 cm\\x00")
    which Postgres TEXT/JSONB columns reject.
    """
    if isinstance(value, str):
        return value.replace("\x00", "")
    if isinstance(value, list):
        return [_sanitize(v) for v in value]
    if isinstance(value, dict):
        return {k: _sanitize(v) for k, v in value.items()}
    return value


def _dict_to_row_kwargs(p: dict) -> dict:
    """Shape a JSON provision for DbProvision() construction."""
    return {
        "chapter99_code": p["chapter99_code"],
        "authority": p["authority"],
        "hs_scope": _sanitize(list(p.get("hs_scope") or [])),
        "hs_scope_type": p["hs_scope_type"],
        "origin_scope": _sanitize(list(p.get("origin_scope") or [])),
        "additional_rate": p.get("additional_rate"),
        "rate_type": p["rate_type"],
        "specific_rate_json": _sanitize(p.get("specific_rate_json")),
        "effective_date": p["effective_date"],
        "effective_date_source": p.get("effective_date_source", "explicit"),
        "expires_date": p.get("expires_date"),
        "exceptions_json": _sanitize(p.get("exceptions_json")),
        "legal_description": _sanitize(p["legal_description"]),
        "source_pdf": p["source_pdf"],
        "source_pages": list(p.get("source_pages") or []),
    }


def apply_changes(session: Session, diff: dict) -> None:
    """INSERT added rows, UPDATE modified rows. Caller commits the session."""
    # INSERT added
    for p in diff["added"]:
        row = DbProvision(**_dict_to_row_kwargs(p))
        session.add(row)

    # UPDATE modified
    for mod in diff["modified"]:
        new = _sanitize(mod["new"])
        existing = session.get(DbProvision, mod["existing_id"])
        if existing is None:
            # Shouldn't happen — row was present at diff time. Log & skip.
            log.warning("modified row id=%d vanished before update", mod["existing_id"])
            continue
        for field in mod["changed_fields"]:
            setattr(existing, field, new.get(field))

    session.commit()


# ─────────────────────────────────────────────────────────────────────────────
# Table presence check
# ─────────────────────────────────────────────────────────────────────────────

def ensure_table_exists(engine) -> None:
    """Raise with a clear message if the chapter99_provisions table isn't there."""
    if not inspect(engine).has_table("chapter99_provisions"):
        raise RuntimeError(
            "chapter99_provisions table does not exist on this database.\n"
            "Run the migration first:\n"
            "    psql $DATABASE_URL -f src/api/NewTariffEngine/migrations/001_create_chapter99_provisions.sql"
        )


def _mask_db_url(url: str) -> str:
    """Return url with password masked, for log/changelog output."""
    import re
    return re.sub(r"://([^:]+):[^@]+@", r"://\1:***@", url)


# ─────────────────────────────────────────────────────────────────────────────
# CLI entry point
# ─────────────────────────────────────────────────────────────────────────────

def _parse_args(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Ingest Chapter 99 provisions into Postgres (dry-run default)."
    )
    p.add_argument("input_json", help="Post-processed provisions JSON (output of ch99_postprocess).")
    p.add_argument("--db-url", default=None,
                   help="Postgres URL. Defaults to DATABASE_URL env var.")
    p.add_argument("--commit", action="store_true",
                   help="Actually write to the DB. Default is dry-run.")
    p.add_argument("--out-dir", default="ingestion_runs",
                   help="Directory where the changelog JSON is written.")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    args = _parse_args(argv or sys.argv[1:])

    db_url = args.db_url or os.getenv("DATABASE_URL")
    if not db_url:
        print("ERROR: no DB URL. Pass --db-url or set DATABASE_URL.", file=sys.stderr)
        return 1
    masked = _mask_db_url(db_url)

    input_path = Path(args.input_json)
    provisions = json.loads(input_path.read_text(encoding="utf-8"))
    log.info("loaded %d provisions from %s", len(provisions), input_path)

    engine = create_engine(db_url, pool_pre_ping=True)
    try:
        ensure_table_exists(engine)
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    SessionLocal = sessionmaker(bind=engine, autoflush=False)
    with SessionLocal() as session:
        diff = diff_against_db(session, provisions)
        committed = False
        if args.commit:
            log.info("applying changes to %s ...", masked)
            apply_changes(session, diff)
            committed = True

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_path = Path(args.out_dir) / f"{timestamp}_changelog.json"
    write_changelog(out_path, input_path=input_path, db_url_label=masked,
                    diff=diff, committed=committed)

    stats = {k: (len(v) if isinstance(v, list) else v) for k, v in diff.items()}
    print()
    print(f"=== ingestion {'COMMITTED' if committed else 'DRY RUN'} ===")
    print(f"  input:          {input_path}")
    print(f"  db:             {masked}")
    print(f"  added:              {stats['added']}")
    print(f"  modified:           {stats['modified']}")
    print(f"  unchanged:          {stats['unchanged']}")
    print(f"  flagged_missing:    {stats['flagged_missing']}")
    print(f"  duplicates_dropped: {stats['duplicates_dropped']}")
    print(f"  changelog:          {out_path}")
    if not committed:
        print()
        print("DRY RUN — no changes written. Re-run with --commit to apply.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
