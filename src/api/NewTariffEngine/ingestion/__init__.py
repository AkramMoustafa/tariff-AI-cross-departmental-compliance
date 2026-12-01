"""
Chapter 99 ingestion package.

Submodules:
  - ch99_schemas:    Pydantic models used both for LLM structured output and
                     for post-extraction validation.
  - ch99_extractor:  GPT-4o-powered PDF -> Chapter99Provision list extractor.
  - ch99_ingest:     (Phase 3) PDF -> changelog + Postgres upsert.
  - verify_cutover:  (Phase 5) side-by-side comparison vs. legacy Section 301 path.
"""
