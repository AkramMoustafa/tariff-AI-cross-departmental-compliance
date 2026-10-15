"""
Load (chapter99_code, hs_code) scope pairs into chapter99_hs_scope.

Takes the JSON output of ch99_notes_extractor and upserts rows. Dedup is
by the DB's UNIQUE (chapter99_code, hs_code) constraint — repeat ingests
of the same pair are no-ops.

Dry-run is the default; pass --commit to write.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import create_engine, inspect
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session, sessionmaker

from src.api.NewTariffEngine.models_ch99 import Chapter99HsScope

log = logging.getLogger(__name__)


def _sanitize(value):
    """Strip Postgres-illegal NUL bytes from strings in nested structures."""
    if isinstance(value, str):
        return value.replace("\x00", "")
    if isinstance(value, list):
        return [_sanitize(v) for v in value]
    if isinstance(value, dict):
        return {k: _sanitize(v) for k, v in value.items()}
    return value


def _dedupe(entries: list[dict]) -> list[dict]:
    """Collapse within-input duplicate (chapter99_code, hs_code) pairs."""
    seen: dict[tuple[str, str], dict] = {}
    for e in entries:
        key = (e["chapter99_code"], e["hs_code"])
        existing = seen.get(key)
        if existing is None:
            seen[key] = e
            continue
        # Merge source_pages if the pair appears on multiple pages.
        pages = sorted(set((existing.get("source_pages") or []) + (e.get("source_pages") or [])))
        existing["source_pages"] = pages
        # Keep the first-seen source_note.
        if existing.get("source_note") is None and e.get("source_note"):
            existing["source_note"] = e["source_note"]
    return list(seen.values())


def diff_against_db(session: Session, new_entries: list[dict]) -> dict:
    """Bucket incoming entries by whether (code, hs_code) exists in DB."""
    existing = {
        (r.chapter99_code, r.hs_code): r
        for r in session.query(Chapter99HsScope).all()
    }
    added: list[dict] = []
    modified: list[dict] = []
    unchanged: list[dict] = []
    for e in new_entries:
        key = (e["chapter99_code"], e["hs_code"])
        row = existing.get(key)
        if row is None:
            added.append(e)
            continue
        # Already in DB. If the extraction has new metadata (source_pages,
        # source_note), update the existing row.
        new_pages = sorted(set((row.source_pages or []) + e.get("source_pages", [])))
        if list(row.source_pages or []) != new_pages:
            modified.append({"new": e, "existing_id": row.id, "new_pages": new_pages})
        else:
            unchanged.append(e)
    return {"added": added, "modified": modified, "unchanged": unchanged}


def apply_changes(session: Session, diff: dict, source_pdf: str) -> None:
    for e in diff["added"]:
        e = _sanitize(e)
        row = Chapter99HsScope(
            chapter99_code=e["chapter99_code"],
            hs_code=e["hs_code"],
            included=True,
            source_note=e.get("source_note"),
            source_pdf=e.get("source_pdf", source_pdf),
            source_pages=e.get("source_pages", []),
            extracted_by=e.get("extracted_by", "llm"),
        )
        session.add(row)
    for mod in diff["modified"]:
        row = session.get(Chapter99HsScope, mod["existing_id"])
        if row is None:
            continue
        row.source_pages = mod["new_pages"]
        if row.source_note is None and mod["new"].get("source_note"):
            row.source_note = mod["new"]["source_note"]
    session.commit()


def _mask_db_url(url: str) -> str:
    import re
    return re.sub(r"://([^:]+):[^@]+@", r"://\1:***@", url)


def _parse_args(argv):
    p = argparse.ArgumentParser(description="Ingest Chapter 99 HS-scope entries into Postgres (dry-run default).")
    p.add_argument("input_json")
    p.add_argument("--db-url", default=None)
    p.add_argument("--commit", action="store_true")
    p.add_argument("--out-dir", default="ingestion_runs")
    p.add_argument("--source-pdf", default="",
                   help="Default source_pdf if a row doesn't have one (optional).")
    return p.parse_args(argv)


def main(argv=None):
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    args = _parse_args(argv or sys.argv[1:])

    db_url = args.db_url or os.getenv("DATABASE_URL")
    if not db_url:
        print("ERROR: no DB URL. Pass --db-url or set DATABASE_URL.", file=sys.stderr)
        return 1
    masked = _mask_db_url(db_url)

    input_path = Path(args.input_json)
    entries = json.loads(input_path.read_text(encoding="utf-8"))
    log.info("loaded %d entries from %s", len(entries), input_path)

    engine = create_engine(db_url, pool_pre_ping=True)
    if not inspect(engine).has_table("chapter99_hs_scope"):
        print("ERROR: chapter99_hs_scope table does not exist. Run 002 migration first.", file=sys.stderr)
        return 2

    deduped = _dedupe(entries)
    log.info("after within-input dedup: %d entries", len(deduped))

    SessionLocal = sessionmaker(bind=engine, autoflush=False)
    with SessionLocal() as session:
        diff = diff_against_db(session, deduped)
        committed = False
        if args.commit:
            apply_changes(session, diff, source_pdf=args.source_pdf)
            committed = True

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    log_path = out_dir / f"{timestamp}_hs_scope_changelog.json"
    log_path.write_text(json.dumps({
        "input": str(input_path),
        "db_url_label": masked,
        "run_at": datetime.now(timezone.utc).isoformat(),
        "committed": committed,
        "stats": {k: len(v) for k, v in diff.items()},
    }, indent=2), encoding="utf-8")

    print()
    print(f"=== HS-scope ingestion {'COMMITTED' if committed else 'DRY RUN'} ===")
    print(f"  input:      {input_path}")
    print(f"  db:         {masked}")
    for k, v in diff.items():
        print(f"  {k:12s} {len(v)}")
    print(f"  changelog:  {log_path}")
    if not committed:
        print()
        print("DRY RUN — pass --commit to write.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
