"""
SQLAlchemy ORM model for the generalized Chapter 99 provisions table.

Table is created by src/api/NewTariffEngine/migrations/001_create_chapter99_provisions.sql.
This module only defines the ORM mapping — it does NOT run DDL (migration owns that).

Covers Section 301, 232, 201, reciprocal tariffs, and future Chapter 99 authorities.
"""
from sqlalchemy import (
    Boolean,
    Column,
    Integer,
    String,
    Text,
    Date,
    Numeric,
    TIMESTAMP,
    CheckConstraint,
    UniqueConstraint,
    Index,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class Chapter99Provision(Base):
    __tablename__ = "chapter99_provisions"

    id = Column(Integer, primary_key=True)

    chapter99_code = Column(String(16), nullable=False)
    authority = Column(String(32), nullable=False)

    hs_scope = Column(ARRAY(Text), nullable=False)
    hs_scope_type = Column(String(16), nullable=False)

    origin_scope = Column(ARRAY(Text), nullable=False)

    additional_rate = Column(Numeric(8, 4), nullable=True)
    rate_type = Column(String(32), nullable=False)
    specific_rate_json = Column(JSONB, nullable=True)

    effective_date = Column(Date, nullable=False)
    expires_date = Column(Date, nullable=True)

    exceptions_json = Column(JSONB, nullable=True)

    legal_description = Column(Text, nullable=False)
    source_pdf = Column(String(256), nullable=False)
    source_pages = Column(ARRAY(Integer), nullable=False)
    effective_date_source = Column(String(32), server_default="explicit")

    extracted_at = Column(TIMESTAMP, server_default=func.now())
    extracted_by = Column(String(32), server_default="llm")

    reviewed_by = Column(String(64), nullable=True)
    reviewed_at = Column(TIMESTAMP, nullable=True)

    __table_args__ = (
        CheckConstraint(
            "authority IN ('SECTION_301', 'SECTION_232', 'SECTION_201', "
            "'IEEPA', 'RECIPROCAL', 'OTHER')",
            name="chk_ch99_authority",
        ),
        CheckConstraint(
            "hs_scope_type IN ('LIST', 'RANGE', 'ALL_CHAPTER', 'ALL')",
            name="chk_ch99_hs_scope_type",
        ),
        CheckConstraint(
            "rate_type IN ('AD_VALOREM', 'SPECIFIC', 'COMPOUND', 'FREE')",
            name="chk_ch99_rate_type",
        ),
        CheckConstraint(
            "extracted_by IN ('llm', 'human_override')",
            name="chk_ch99_extracted_by",
        ),
        CheckConstraint(
            "effective_date_source IN ('explicit', 'pdf_revision', 'known_eo_date')",
            name="chk_ch99_effective_date_source",
        ),
        UniqueConstraint(
            "chapter99_code", "effective_date",
            name="uq_ch99_code_effective",
        ),
        Index("idx_ch99_hs_scope", "hs_scope", postgresql_using="gin"),
        Index("idx_ch99_origin_scope", "origin_scope", postgresql_using="gin"),
        Index("idx_ch99_effective", "effective_date", "expires_date"),
        Index("idx_ch99_code_effective", "chapter99_code", "effective_date"),
    )

    def __repr__(self) -> str:
        return (
            f"<Chapter99Provision(code={self.chapter99_code!r}, "
            f"authority={self.authority!r}, rate={self.additional_rate}, "
            f"effective={self.effective_date})>"
        )


class Chapter99HsScope(Base):
    """
    Links a Chapter 99 provision to one specific HS code in its real scope.

    Only needed when a provision's hs_scope is ['ALL'] or references a U.S.
    note by name — the LIST provisions with their own hs_scope arrays are
    already resolved and do not need rows here.
    """
    __tablename__ = "chapter99_hs_scope"

    id = Column(Integer, primary_key=True)

    chapter99_code = Column(String(16), nullable=False)
    hs_code = Column(String(32), nullable=False)
    included = Column(Boolean, nullable=False, server_default="true")

    source_note = Column(String(64), nullable=True)
    source_pdf = Column(String(256), nullable=False)
    source_pages = Column(ARRAY(Integer), nullable=False)

    extracted_at = Column(TIMESTAMP, server_default=func.now())
    extracted_by = Column(String(32), server_default="regex")

    reviewed_by = Column(String(64), nullable=True)
    reviewed_at = Column(TIMESTAMP, nullable=True)

    __table_args__ = (
        UniqueConstraint("chapter99_code", "hs_code", name="uq_ch99_scope"),
        CheckConstraint(
            "extracted_by IN ('regex', 'llm', 'human_override')",
            name="chk_ch99_scope_extracted_by",
        ),
        Index("idx_ch99_scope_code", "chapter99_code"),
        Index("idx_ch99_scope_hs", "hs_code"),
        Index("idx_ch99_scope_hs_included", "hs_code", "included"),
    )

    def __repr__(self) -> str:
        return (
            f"<Chapter99HsScope(code={self.chapter99_code!r}, "
            f"hs={self.hs_code!r}, included={self.included})>"
        )
