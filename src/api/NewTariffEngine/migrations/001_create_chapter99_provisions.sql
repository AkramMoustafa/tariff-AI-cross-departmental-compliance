-- 001_create_chapter99_provisions.sql
--
-- Generalized Chapter 99 provisions table.
--
-- Replaces the Section 301-only pair (section301_scope + section301_chapter99)
-- with ONE table that stores any Chapter 99 surcharge: Section 301, 232, 201,
-- 2025 reciprocal tariffs, or future authorities.
--
-- The old tables are NOT touched by this migration. They stay in place as a
-- rollback path. Cutover to the new table happens in engine.py (Phase 4).

BEGIN;

CREATE TABLE IF NOT EXISTS chapter99_provisions (
    id                  SERIAL        PRIMARY KEY,

    chapter99_code      VARCHAR(16)   NOT NULL,
    authority           VARCHAR(32)   NOT NULL,

    hs_scope            TEXT[]        NOT NULL,
    hs_scope_type       VARCHAR(16)   NOT NULL,

    origin_scope        TEXT[]        NOT NULL,

    additional_rate     NUMERIC(8, 4),
    rate_type           VARCHAR(32)   NOT NULL,
    specific_rate_json  JSONB,

    effective_date      DATE          NOT NULL,
    expires_date        DATE,

    exceptions_json     JSONB,

    legal_description       TEXT          NOT NULL,
    source_pdf              VARCHAR(256)  NOT NULL,
    source_pages            INTEGER[]     NOT NULL,

    effective_date_source   VARCHAR(32)   DEFAULT 'explicit',

    extracted_at            TIMESTAMP     DEFAULT NOW(),
    extracted_by            VARCHAR(32)   DEFAULT 'llm',

    reviewed_by             VARCHAR(64),
    reviewed_at             TIMESTAMP,

    CONSTRAINT chk_ch99_authority CHECK (
        authority IN (
            'SECTION_301', 'SECTION_232', 'SECTION_201',
            'IEEPA', 'RECIPROCAL', 'OTHER'
        )
    ),
    CONSTRAINT chk_ch99_hs_scope_type CHECK (
        hs_scope_type IN ('LIST', 'RANGE', 'ALL_CHAPTER', 'ALL')
    ),
    CONSTRAINT chk_ch99_rate_type CHECK (
        rate_type IN ('AD_VALOREM', 'SPECIFIC', 'COMPOUND', 'FREE')
    ),
    CONSTRAINT chk_ch99_extracted_by CHECK (
        extracted_by IN ('llm', 'human_override')
    ),
    CONSTRAINT chk_ch99_effective_date_source CHECK (
        effective_date_source IN ('explicit', 'pdf_revision', 'known_eo_date')
    ),
    CONSTRAINT uq_ch99_code_effective UNIQUE (chapter99_code, effective_date)
);

-- GIN indexes on array columns so "does any HS code / origin match" is fast.
CREATE INDEX IF NOT EXISTS idx_ch99_hs_scope
    ON chapter99_provisions USING GIN (hs_scope);

CREATE INDEX IF NOT EXISTS idx_ch99_origin_scope
    ON chapter99_provisions USING GIN (origin_scope);

-- B-tree on the date window for point-in-time queries.
CREATE INDEX IF NOT EXISTS idx_ch99_effective
    ON chapter99_provisions (effective_date, expires_date);

-- Composite lookup for the ingestion dedup key.
CREATE INDEX IF NOT EXISTS idx_ch99_code_effective
    ON chapter99_provisions (chapter99_code, effective_date);

COMMIT;
