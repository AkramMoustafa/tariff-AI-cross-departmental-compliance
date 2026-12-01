-- 002_create_chapter99_hs_scope.sql
--
-- Resolves the "hs_scope=['ALL']" over-match on Chapter 99 provisions whose
-- real HS list lives inside a U.S. note (e.g. "U.S. note 20(b) to subchapter
-- III" for Section 301 List 1). Each row is one (provision, HS code) pair.
--
-- The parent chapter99_provisions row remains the legal source of truth; this
-- table only enumerates which HS codes a 'LIST-by-reference' provision covers.
--
-- Logical reference: chapter99_code is NOT a foreign key because
-- chapter99_provisions can hold multiple versions per code (different
-- effective_dates). The relationship is to the logical rule, not a row.

BEGIN;

CREATE TABLE IF NOT EXISTS chapter99_hs_scope (
    id              SERIAL        PRIMARY KEY,

    chapter99_code  VARCHAR(16)   NOT NULL,
    hs_code         VARCHAR(32)   NOT NULL,          -- 4-10 digit, with dots
    included        BOOLEAN       NOT NULL DEFAULT TRUE,

    -- Audit / source
    source_note     VARCHAR(64),                     -- "U.S. note 20(b)"
    source_pdf      VARCHAR(256)  NOT NULL,
    source_pages    INTEGER[]     NOT NULL,

    extracted_at    TIMESTAMP     DEFAULT NOW(),
    extracted_by    VARCHAR(32)   DEFAULT 'regex',   -- 'regex' or 'llm' or 'human_override'

    reviewed_by     VARCHAR(64),
    reviewed_at     TIMESTAMP,

    CONSTRAINT uq_ch99_scope UNIQUE (chapter99_code, hs_code),
    CONSTRAINT chk_ch99_scope_extracted_by CHECK (
        extracted_by IN ('regex', 'llm', 'human_override')
    )
);

-- Fast lookups by provision (what codes does 9903.88.01 cover?)
CREATE INDEX IF NOT EXISTS idx_ch99_scope_code
    ON chapter99_hs_scope (chapter99_code);

-- Fast lookups by HS (which provisions cover HS 8471.30?)
CREATE INDEX IF NOT EXISTS idx_ch99_scope_hs
    ON chapter99_hs_scope (hs_code);

-- Composite for the common engine query
CREATE INDEX IF NOT EXISTS idx_ch99_scope_hs_included
    ON chapter99_hs_scope (hs_code, included);

COMMIT;
