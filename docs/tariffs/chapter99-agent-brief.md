# Chapter 99 Agent — what we want, not how to build it

This is a brief for the developer building the Chapter 99 agent. It explains **what the agent is for**, not how to implement it. Pick your own stack, model, prompt shape, and tool interface. The goal is correctness and defensibility, not a specific architecture.

**One sentence:** Build a **non-deterministic agent** that reads USITC Chapter 99 PDFs, resolves each legal provision down to the HS codes it binds to, and emits structured rows a duty calculator can query — flagging anything it cannot cleanly compute instead of guessing.

---

## What you have to work with

**One thing:** a SQL table containing the universe of HS codes (base HTS, Chapters 1–97). Treat it as the authoritative list of valid HS codes. When the agent extracts an HS scope from a Chapter 99 provision, it should resolve those scope entries against this table.

That's it. No existing extractor, no existing provisions table, no existing engine. You are building the agent and the output schema from zero.

---

## What Chapter 99 is and why we need the agent

US import duty on any product is:

```
total duty = base duty (HS Chapters 1–97) + stacked Chapter 99 surcharges
```

Chapter 99 is where Section 301 China tariffs, Section 232 steel/aluminum/auto duties, Section 201 safeguards, IEEPA national-emergency tariffs, and FTA preferences live. These rules change constantly, live in an ~800-page USITC PDF, and historically have been maintained by hand. Miss one surcharge and the duty on a purchase order is wrong by 10–50%.

The agent's job is to turn the PDF into structured, queryable data without a human reading every page.

---

## What granularity means here

A Chapter 99 provision is only useful at the resolution of **the exact HS codes it binds to**. A provision text saying *"products of China enumerated in U.S. note 20(b)"* is semantically empty until note 20(b) is resolved into a concrete HS list.

So "granularity" = **one record per `(provision, hs_code)` pair, with every condition that modifies that pair attached to it**: country of origin, effective date, importer intent, quota status, FTA preference program — all of it. The agent's output has to be queryable at that grain, or no downstream calculator can use it.

---

## Three examples that show why this is hard

These are real excerpts from Chapter 99. Each one breaks a different assumption a naive extractor would make. The agent must produce something useful for each.

### Example 1 — Conditional, discretionary, retroactive exception

A U.S. note to heading **9901.00.50** says:

> For purposes of heading 9901.00.50, the phrase "is suitable for any such uses" does not include ethyl alcohol (provided for in subheadings 2207.10.60 and 2207.20) that is certified by the importer of record to the satisfaction of the Commissioner of Customs ... to be ethyl alcohol ... imported for uses other than liquid motor fuel use ... If he is not satisfied within a reasonable period of time not less than 18 months from the date of entry, then the duties ... shall be payable retroactive to the date of entry.

**What breaks:** the duty depends on importer *intent*, a Commissioner's *discretion*, an *18-month horizon*, and can apply *retroactively*. None of this is a function of `(hs_code, origin, date)` at the moment of import.

**What we want the agent to produce:** a record with the HS codes captured, the condition captured in a structured form, flagged as `conditional = true` and `human_review_required = true`, with the verbatim legal text attached so a human reviewer or auditor can read it.

### Example 2 — Tariff table with Special Program Indicators and footnotes

The actual HTS tariff row for **9901.00.50**:

```
Article: Ethyl alcohol (provided for in 2207.10.60 and 2207.20) ... (including
         motor fuel provided for in 2710.12.15, 2710.19.16, 2710.19.24, 2710.20.15)
Col 1 General: 14.27¢/liter
Col 1 Special: No change (A) | Free (CA, IL, MX) | See note 3 (E) | See note 3(e) (CO, PE)
Col 2:         14.27¢/liter
Footnote 1/:   Before 1/1/2012, except [Highway Trust Fund financing conditional...]
```

**What breaks:**
- The parenthetical **inside the article description** is the HS scope — no separate note lookup needed. A naive extractor that only looks at U.S. notes for scope will miss this.
- The Special column lists **FTA preferences by country code**. A flat `origin_scope` array can't represent "free from Mexico under USMCA, 14.27¢/L for everyone else."
- Column 2 is a different number for non-MFN countries. "The duty" is not a single value.
- Footnote 1 is a statutory conditional (tied to the Highway Trust Fund financing rate under a specific Internal Revenue Code section) with its own sunset.

**What we want the agent to produce:** HS scope resolved from the article description inline, per-country-code preferential rates (`(CA, IL, MX) → Free`, `(CO, PE) → conditional`), Column 2 captured as a separate rate, footnote conditions as structured flags.

### Example 3 — Tariff-rate quota with parent-child provisions

From Subchapter XVIII (US-Colombia TPA), heading **9918.04.50**:

```
9918.04.50  Dairy goods of Colombia (subheadings 0406.10.08, 0406.10.18,
            0406.10.28, 0406.10.38, ... 0406.90.97 or 1901.90.36),
            subject to quantitative limits in U.S. note 6             Free (CO)

  Other:  (= over-quota tiers)
    9918.04.51  [subset of HS codes]                                  Free (CO)
    9918.04.52  [another subset]                                      Free (CO)
    9918.04.53  ...
```

U.S. note 6 contains a year-by-year quota schedule (metric tons per year, growing annually until 2025 when the limit ceases). A compiler's note says the subchapter has expired but is retained through 2026-12-31 for entry processing.

**What breaks:**
- **Tariff-rate quotas** — the rate depends on cumulative annual import volume CBP tracks. Downstream systems don't know how much of a quota is left.
- **Parent-child provisions** — `.50` is the in-quota rate; `.51–.55` are over-quota tiers for narrower HS subsets. They are not independent provisions.
- **Year-by-year quota schedule** lives in a prose table in the notes with messy column layout; single-shot per-page LLM extraction mangles it.
- **Expired-but-retained** — the status is neither "active" nor "deleted"; it's "still in the HTS so CBP can process back-dated entries."
- Every FTA has one of these subchapters (Oman, Australia, Peru, Colombia, Korea, Panama, etc.). The agent needs to understand that pattern, not just `9903.XX.XX`.

**What we want the agent to produce:** quota schedule as structured yearly data, parent-child linkage between `.50` and the over-quota tiers, a rate type that distinguishes in-quota vs. over-quota, a status flag that captures "expired but retained," and a user-facing warning rather than a confident single number.

---

## Why non-deterministic

The three examples share a shape: **the right answer requires reading something that isn't on the page you were handed**.

- Example 1: read the heading, then read the U.S. note that modifies it, then decide whether the exception is resolvable.
- Example 2: read the tariff table, then interpret the Special Program Indicators, then follow the footnote reference, then read the referenced U.S. note.
- Example 3: read the parent heading, the over-quota sub-headings, the quota schedule in a different section, and the compiler's note on expiration — all living in different parts of the document.

A deterministic per-page extractor can't do this. The agent needs to be able to:

- Decide *"this references note 20(b), I should go read note 20(b)"* and actually fetch and read it.
- Decide *"this is a quota, not a flat rate — I need to extract a schedule, not a single number."*
- Decide *"I cannot resolve this cleanly, flag it for human review"* rather than hallucinate a confident answer.

That is a loop with tool use and a judgment call. Which is to say: an agent, not a parser.

---

## How the output will be used

The agent's output is consumed by a downstream duty calculator. The calculator takes a `(hs_code, origin_country, date)` tuple and returns the full stack of applicable surcharges plus any warnings. For this to work, the agent must emit records that:

1. **Join to the HS codes table on a resolved HS code.** No prose scope. If scope cannot be resolved, flag the provision instead of writing an unresolvable row.
2. **Are queryable at the `(hs_code, origin, date)` grain.** Country as ISO-2 (or a sentinel like `ALL`), effective and expiration dates as real dates, rate as a computable number or a structured object for specific/compound/quota cases.
3. **Carry their own flags.** A provision that cannot be reduced to a number should still produce a record with `conditional = true` / `human_review_required = true` / `warning_text = "<human-readable>"` so the calculator can surface a warning card instead of silently dropping it.
4. **Preserve provenance.** `source_pdf`, `source_pages`, verbatim `legal_description`, and ideally a trace of what the agent read to produce the row. If a customs auditor asks "why 25%?" we must be able to answer with document citations.

Three design principles that follow from this:

- **Capture everything, compute what's computable, flag what isn't.** A record the calculator can't reduce to a number is still valuable if it tells the frontend to show a warning.
- **Verbatim legal text is non-negotiable.** The agent is allowed to be creative about *what* to extract. It is not allowed to paraphrase legal language.
- **"I don't know" is a valid output.** Better to flag a provision as unresolvable than to emit a wrong number.

---

## Ideas worth considering (not prescriptions)

- **Tool-using agent over single-shot prompts.** Tools such as `read_page(n)`, `resolve_us_note(ref)`, `lookup_hs_code(code)`, `read_adjacent_pages(n, k)` let the agent follow cross-references instead of guessing.
- **Triage first.** The agent's first decision per provision: `COMPUTABLE | CONDITIONAL | QUOTA | PREFERENCE | ESCALATE_TO_HUMAN`. Each class gets different downstream handling.
- **Design the output schema around the examples above.** If the three examples here can all produce usable records in your schema, the long tail of Chapter 99 probably can too.
- **Human-in-the-loop queue.** Records flagged `human_review_required` go to a review UI where a trade-compliance expert accepts, edits, or rejects before they are considered live.
- **Re-ingestion as a first-class concern.** USITC revises the PDF several times a year. The agent should be able to re-run against a new revision and produce a changelog of what was added, changed, or removed — not just overwrite silently.

Pick the shape that makes sense to you. The constraint is correctness at the `(hs_code, origin, date)` grain plus honest flagging of what can't be computed — not a specific implementation.

---

## What success looks like

- The three examples above produce usable records (some fully computed, some flagged — both acceptable).
- Coverage spans the full Chapter 99, not just one subchapter.
- No wrong numbers reach downstream. Flagged is fine. Wrong is not.
- Every record is defensible with document citations.

If the agent gets to *"I read these pages, here is what I found, here is what I am not sure about"* — that is the goal. An honest flag beats a confident mistake.
