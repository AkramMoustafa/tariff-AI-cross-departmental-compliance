from sqlalchemy import create_engine, text
import os
from datetime import date
from src.api.NewTariffEngine.calctor_service import calculate_total_duty_payable
from src.api.NewTariffEngine.tariff_service import get_tariff_api
DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is not set")

engine = create_engine(DATABASE_URL, pool_pre_ping=True)


# ─────────────────────────────────────────────────────────────────────────────
# Chapter 99 — generalized query over the new chapter99_provisions table
# ─────────────────────────────────────────────────────────────────────────────

def _hs_variants(hs_code: str) -> list[str]:
    """
    Build the list of dotted HS prefixes that could appear in a provision's
    hs_scope array. We include every granularity so a 10-digit input HS
    matches an 8-digit, 6-digit, 4-digit, or chapter-level scope.
    """
    hs = (hs_code or "").strip()
    if not hs:
        return []
    # Keep dots: provisions store codes as they appeared in the PDF, with dots.
    variants = {hs}
    for cut in (10, 8, 7, 6, 5, 4):
        if len(hs) >= cut:
            variants.add(hs[:cut])
    # Chapter (first 2 digits before any dot).
    chapter = hs.split(".", 1)[0][:2]
    if chapter:
        variants.add(chapter)
    variants.add("ALL")
    return sorted(variants)


def _hs_scope_variants(hs_code: str) -> list[str]:
    """
    Variants to look up in chapter99_hs_scope. Narrower than _hs_variants:
    excludes 'ALL' and bare chapter numbers because scope rows are specific
    HS codes (6-10 digits with dots as they appear in U.S. notes).
    """
    hs = (hs_code or "").strip()
    if not hs:
        return []
    variants = {hs}
    for cut in (10, 8, 7, 6):
        if len(hs) >= cut:
            candidate = hs[:cut]
            if not candidate.endswith("."):
                variants.add(candidate)
    return sorted(variants)


def get_applicable_chapter99_duties(
    hs_code: str,
    origin_country: str,
    on_date: date | None = None,
    *,
    primary_only: bool = False,
) -> list[dict]:
    """
    Return every Chapter 99 provision in chapter99_provisions that applies to
    this (hs_code, origin_country, on_date) tuple.

    Matching rules:
      - hs_scope matches if any prefix of hs_code (down to the 2-digit chapter)
        is present in the provision's hs_scope array, or if the array contains
        'ALL'.
      - origin_scope matches if origin_country is in origin_scope, or if the
        array contains 'ALL'.
      - effective_date <= on_date AND (expires_date IS NULL OR expires_date > on_date).

    Point-in-time dedup: when the DB has multiple rows for the same
    chapter99_code with different effective_dates (common for historical USTR
    List revisions), only the LATEST effective_date <= on_date is returned.
    This prevents inflated totals from stacking historical snapshots.

    Args:
      primary_only: if True, filter out rate_type='FREE' rows. Use this when
        summing a duty (FREE provisions are exemption riders, not duties).
        Default False — callers get the full picture for transparency.

    Returns a list of dicts (possibly empty). Multiple provisions can apply —
    Section 301, Section 232, IEEPA, and Section 201 stack independently.
    """
    on_date = on_date or date.today()
    origin = (origin_country or "").strip().upper()
    hs_vars = _hs_variants(hs_code)

    if not hs_vars or not origin:
        return []

    free_filter = "" if not primary_only else "AND p.rate_type != 'FREE'"
    hs_scope_vars = _hs_scope_variants(hs_code)

    # DISTINCT ON (chapter99_code) + ORDER BY code, effective_date DESC
    # picks the latest valid version per code.
    #
    # The "resolved HS scope" subclause gates provisions whose hs_scope is a
    # placeholder like ['ALL'] because the real list lives in a U.S. note.
    # If chapter99_hs_scope has rows for the code, we require the queried HS
    # to be in them. Provisions without resolved rows fall back to the raw
    # hs_scope match (so partially-ingested data degrades gracefully).
    sql = text(f"""
        SELECT * FROM (
            SELECT DISTINCT ON (p.chapter99_code)
                p.chapter99_code,
                p.authority,
                p.additional_rate,
                p.rate_type,
                p.specific_rate_json,
                p.effective_date,
                p.effective_date_source,
                p.expires_date,
                p.exceptions_json,
                p.legal_description,
                p.source_pdf,
                p.source_pages,
                p.hs_scope,
                p.hs_scope_type,
                p.origin_scope
            FROM chapter99_provisions p
            WHERE p.hs_scope && :hs_vars
              AND (p.origin_scope && ARRAY[:origin]::text[] OR 'ALL' = ANY(p.origin_scope))
              AND p.effective_date <= :on_date
              AND (p.expires_date IS NULL OR p.expires_date > :on_date)
              {free_filter}
              AND (
                NOT EXISTS (
                    SELECT 1 FROM chapter99_hs_scope s
                    WHERE s.chapter99_code = p.chapter99_code
                )
                OR EXISTS (
                    SELECT 1 FROM chapter99_hs_scope s
                    WHERE s.chapter99_code = p.chapter99_code
                      AND s.included = TRUE
                      AND s.hs_code = ANY(:hs_scope_vars)
                )
              )
            ORDER BY p.chapter99_code, p.effective_date DESC
        ) latest
        ORDER BY
            CASE authority
                WHEN 'SECTION_301' THEN 1
                WHEN 'SECTION_232' THEN 2
                WHEN 'SECTION_201' THEN 3
                WHEN 'IEEPA'       THEN 4
                WHEN 'RECIPROCAL'  THEN 5
                ELSE 9
            END,
            chapter99_code
    """)

    with engine.connect() as conn:
        rows = conn.execute(sql, {
            "hs_vars": hs_vars,
            "hs_scope_vars": hs_scope_vars or [""],  # non-empty to satisfy ANY()
            "origin": origin,
            "on_date": on_date,
        }).mappings().all()

    return [dict(r) for r in rows]


def sum_chapter99_ad_valorem(provisions: list[dict]) -> dict:
    """
    Sum ad-valorem rates across applicable Chapter 99 provisions. Non-ad-valorem
    rate types (SPECIFIC, COMPOUND) are reported separately so callers can
    surface them without silently rolling them into a percentage.

    Returns:
      {
        "total_ad_valorem_percent": 50.0,
        "contributions": [
          {"chapter99_code": "9903.88.03", "authority": "SECTION_301", "rate": 25.0},
          {"chapter99_code": "9903.01.20", "authority": "IEEPA",       "rate": 25.0},
        ],
        "non_ad_valorem": [
          {"chapter99_code": "9903.XX.XX", "rate_type": "SPECIFIC", "specific_rate_json": {...}},
        ],
      }
    """
    total = 0.0
    contributions: list[dict] = []
    non_av: list[dict] = []
    for p in provisions:
        if p.get("rate_type") == "AD_VALOREM" and p.get("additional_rate") is not None:
            rate = float(p["additional_rate"])
            total += rate
            contributions.append({
                "chapter99_code": p["chapter99_code"],
                "authority": p["authority"],
                "rate": rate,
            })
        elif p.get("rate_type") == "FREE":
            # Explicit exemption; contributes 0% — surface it so callers see why.
            contributions.append({
                "chapter99_code": p["chapter99_code"],
                "authority": p["authority"],
                "rate": 0.0,
            })
        elif p.get("rate_type") in ("SPECIFIC", "COMPOUND"):
            non_av.append({
                "chapter99_code": p["chapter99_code"],
                "authority": p["authority"],
                "rate_type": p["rate_type"],
                "specific_rate_json": p.get("specific_rate_json"),
            })

    return {
        "total_ad_valorem_percent": total,
        "contributions": contributions,
        "non_ad_valorem": non_av,
    }

def normalize_hs(hs: str) -> str:
    """Remove dots and whitespace from HS code"""
    if not hs:
        return ""
    return hs.replace(".", "").strip()


def get_8_digit_hts(hs_code: str) -> str:
    """
    Section 301 scope is evaluated at the 8-digit HTSUS level
    """
    hs = normalize_hs(hs_code)
    if len(hs) >= 10:
        return hs[:8]
    return hs
import re

def parse_ad_valorem_rate(rate) -> float:
    """
    Extracts ad valorem percentage from HTS legal duty text.

    Handles:
    - "Free"
    - "25%"
    - "7.5 %"
    - "The duty provided in the applicable subheading + 25"
    - "The duty provided in the applicable subheading + 7.5%"
    """

    if not rate:
        return 0.0

    # Already numeric
    if isinstance(rate, (int, float)):
        return float(rate)

    rate = rate.strip().lower()

    if rate == "free":
        return 0.0

    # Find first number in the string (integer or decimal)
    match = re.search(r"(\d+(\.\d+)?)", rate)

    if match:
        return float(match.group(1))

    # Fallback: no numeric duty found
    return 0.0


def is_subject_to_section301(hs_code: str, origin_country: str) -> bool:
    """
    True iff a SECTION_301 Chapter 99 provision applies to this (hs, origin, today).

    Thin wrapper over get_applicable_chapter99_duties — the generalized query
    on the new chapter99_provisions table — filtered to Section 301 authority.
    Backward-compatible with legacy callers.
    """
    for p in get_applicable_chapter99_duties(hs_code, origin_country):
        if p.get("authority") == "SECTION_301":
            return True
    return False


def get_section301_duty(hs_code: str, origin_country: str) -> dict | None:
    """
    Return the first applicable Section 301 provision in the legacy dict shape:
        {
          "applies": True,
          "chapter_99_code": "9903.88.03",
          "additional_duties_text": "25.0%",     # free-text for parse_ad_valorem_rate
          "legal_description": "...",
        }
    Returns None if no Section 301 provision applies.

    Backward-compatible with tariff_route.py and the legacy calculator path.
    """
    for p in get_applicable_chapter99_duties(hs_code, origin_country):
        if p.get("authority") != "SECTION_301":
            continue
        rate = p.get("additional_rate")
        rate_text = f"{float(rate)}%" if rate is not None else "Free"
        return {
            "applies": True,
            "chapter_99_code": p["chapter99_code"],
            "additional_duties_text": rate_text,
            "legal_description": p.get("legal_description", ""),
        }
    return None



def calculate_total_ad_valorem(base_tariff_rate, section301: dict | None) -> dict:
    """
    Adds base tariff + Section 301 duty (ad valorem only)
    """

    base_rate = parse_ad_valorem_rate(base_tariff_rate)

    section301_rate = 0.0
    if section301:
        section301_rate = parse_ad_valorem_rate(
            section301.get("additional_duties_text")
        )

    return {
        "base_rate_percent": base_rate,
        "section301_rate_percent": section301_rate,
        "total_rate_percent": base_rate + section301_rate
    }

def get_tariff_with_duty_payable(
    hs_code: str,
    origin_country: str,
    customs_value: float,
    freight: float = 0.0,
    insurance: float = 0.0
) -> dict:

    # Existing tariff logic
    tariff = get_tariff_api(hs_code, origin_country)

    # Section 301
    section301 = get_section301_duty(hs_code, origin_country)

    # Percent math (already correct in your system)
    rates = calculate_total_ad_valorem(
        base_tariff_rate=tariff["base_tariff"]["rate"],
        section301=section301
    )

    # 💰 Final USD calculation
    duty_payable = calculate_total_duty_payable(
        customs_value=customs_value,
        freight=freight,
        insurance=insurance,
        total_ad_valorem_rate=rates["total_rate_percent"]
    )

    # 🔗 Attach without breaking anything
    return {
        **tariff,
        "section_301": section301 or {"applies": False},
        "calculated_duties": rates,
        "duty_payable": duty_payable
    }


# def get_tariff_with_duty_payable(
#     hs_code: str,
#     origin_country: str,
#     customs_value: float,
#     freight: float = 0.0,
#     insurance: float = 0.0
# ) -> dict:

#     # Existing tariff logic
#     tariff = get_tariff_api(hs_code, origin_country)

#     # Section 301
#     section301 = get_section301_duty(hs_code, origin_country)

#     # Percent math (already correct in your system)
#     rates = calculate_total_ad_valorem(
#         base_tariff_rate=tariff["final_tariff"]["rate"],
#         section301=section301
#     )

#     # 💰 Final USD calculation
#     duty_payable = calculate_total_duty_payable(
#         customs_value=customs_value,
#         freight=freight,
#         insurance=insurance,
#         total_ad_valorem_rate=rates["total_rate_percent"]
#     )


#     return {
#         **tariff,
#         "section_301": section301 or {"applies": False},
#         "calculated_duties": rates,
#         "duty_payable": duty_payable
#     }


if __name__ == "__main__":

    hs_input = "01019040"   
    origin = "CN"
    
    tariff = get_tariff_api(hs_input, origin)
    base_tariff_rate = tariff["final_tariff"]["rate"]
    print("GGGGGGGGGGGGGGGGGGGGGGGGGGGG", get_tariff_api(hs_input, origin))


    print("\n🔎 INPUT")
    print("HS Code:", hs_input)
    print("Origin:", origin)

    section301 = get_section301_duty(hs_input, origin)

    if section301:
        print("\n✅ Section 301 applies")
        print(section301)
    else:
        print("\n❌ Section 301 does NOT apply")

    result = calculate_total_ad_valorem(
        base_tariff_rate=base_tariff_rate,
        section301=section301
    )

    print("\n💰 DUTY CALCULATION")
    print(f"Base Duty: {result['base_rate_percent']}%")
    print(f"Section 301: {result['section301_rate_percent']}%")
    print(f"TOTAL DUTY: {result['total_rate_percent']}%")
