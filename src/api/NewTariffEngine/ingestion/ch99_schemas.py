"""
Pydantic schemas for Chapter 99 extraction.

Two layers:

1. Chapter99ProvisionRaw / Chapter99Page
   Shape that GPT-4o returns under structured outputs. Dates are strings here
   because OpenAI's strict JSON schema mode does not support the `date` type.

2. Chapter99Provision
   Validated form with real date objects, derived from the raw LLM output.
   This is what callers consume and what gets upserted to Postgres in Phase 3.
"""
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


# ─────────────────────────────────────────────────────────────────────────────
# Nested models used by both raw and validated forms
# ─────────────────────────────────────────────────────────────────────────────

class SpecificRate(BaseModel):
    """Per-unit duty component for SPECIFIC or COMPOUND rate types."""
    amount: float
    unit: str
    plus_percent: float | None = None


class Exceptions(BaseModel):
    """Carve-outs in a provision's legal text."""
    company_exceptions: list[str] = Field(default_factory=list)
    product_exceptions: list[str] = Field(default_factory=list)


# ─────────────────────────────────────────────────────────────────────────────
# Raw layer: what GPT-4o returns under structured outputs
# ─────────────────────────────────────────────────────────────────────────────

Authority = Literal[
    "SECTION_301",   # 9903.88.xx  China retaliatory
    "SECTION_232",   # 9903.76.xx, 9903.80.xx, 9903.81.xx  steel/aluminum/autos
    "SECTION_201",   # 9903.90-99.xx  safeguards
    "IEEPA",         # 9903.01.xx, 9903.02.xx  national-emergency / reciprocal
    "RECIPROCAL",    # pre-IEEPA reciprocal usage; kept for back-compat
    "OTHER",
]
HsScopeType = Literal["LIST", "RANGE", "ALL_CHAPTER", "ALL"]
RateType = Literal["AD_VALOREM", "SPECIFIC", "COMPOUND", "FREE"]

# How the effective_date was determined.
# - "explicit"     — the LLM found an explicit date in the source text.
# - "pdf_revision" — fell back to the PDF revision date (needs human review).
# - "known_eo_date" — overridden by a known executive-order date lookup.
EffectiveDateSource = Literal["explicit", "pdf_revision", "known_eo_date"]


class Chapter99ProvisionRaw(BaseModel):
    """
    Shape produced by the LLM. Every field is required so OpenAI's strict mode
    accepts the schema; nullability is expressed with `| None`.
    """
    chapter99_code: str
    authority: Authority
    hs_scope: list[str]
    hs_scope_type: HsScopeType
    origin_scope: list[str]
    additional_rate: float | None
    rate_type: RateType
    specific_rate_json: SpecificRate | None
    effective_date: str          # ISO 8601 "YYYY-MM-DD"
    expires_date: str | None     # ISO 8601 or null
    exceptions_json: Exceptions | None
    legal_description: str


class Chapter99Page(BaseModel):
    """
    Wrapper so the LLM returns an object (strict mode disallows top-level arrays).
    """
    provisions: list[Chapter99ProvisionRaw]


# ─────────────────────────────────────────────────────────────────────────────
# Validated layer: what the extractor hands back to callers
# ─────────────────────────────────────────────────────────────────────────────

CODE_PATTERN = r"^9903\.\d{2}\.\d{2}(\.\d{2})?$"


class Chapter99Provision(BaseModel):
    """
    Fully validated provision. Dates are real `date` objects, codes match the
    Chapter 99 pattern, and rates are bounded. Ready to upsert.
    """
    chapter99_code: str = Field(pattern=CODE_PATTERN)
    authority: Authority
    hs_scope: list[str]
    hs_scope_type: HsScopeType
    origin_scope: list[str]
    additional_rate: float | None = None
    rate_type: RateType
    specific_rate_json: SpecificRate | None = None
    effective_date: date
    effective_date_source: EffectiveDateSource = "explicit"
    expires_date: date | None = None
    exceptions_json: Exceptions | None = None
    legal_description: str
    source_pdf: str
    source_pages: list[int]  # primary definition page first; HS-list pages follow

    @field_validator("additional_rate")
    @classmethod
    def _rate_sane(cls, v: float | None) -> float | None:
        if v is not None and (v < 0 or v > 1000):
            raise ValueError(f"rate out of range: {v}")
        return v

    @field_validator("hs_scope", "origin_scope")
    @classmethod
    def _not_empty(cls, v: list[str]) -> list[str]:
        if not v:
            raise ValueError("list must not be empty")
        return v

    @classmethod
    def from_raw(
        cls,
        raw: Chapter99ProvisionRaw,
        source_pdf: str,
        source_page: int,
    ) -> "Chapter99Provision":
        """Promote a raw LLM response into a validated provision."""
        return cls(
            chapter99_code=raw.chapter99_code,
            authority=raw.authority,
            hs_scope=raw.hs_scope,
            hs_scope_type=raw.hs_scope_type,
            origin_scope=raw.origin_scope,
            additional_rate=raw.additional_rate,
            rate_type=raw.rate_type,
            specific_rate_json=raw.specific_rate_json,
            effective_date=_parse_iso_date(raw.effective_date),
            effective_date_source="explicit",  # patched to "pdf_revision" by postprocess if needed
            expires_date=_parse_iso_date(raw.expires_date) if raw.expires_date else None,
            exceptions_json=raw.exceptions_json,
            legal_description=raw.legal_description,
            source_pdf=source_pdf,
            source_pages=[source_page],  # extended by postprocess for cross-page HS lists
        )


def _parse_iso_date(s: str) -> date:
    """
    Accept 'YYYY-MM-DD' only. Reject the long tail (US-style dates, timestamps,
    phrases like 'upon publication') by raising — the LLM prompt instructs it
    to use ISO 8601 and to fall back to the PDF revision date.
    """
    return datetime.strptime(s.strip(), "%Y-%m-%d").date()
