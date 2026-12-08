# Manuscript vs. Repository Audit & Discrepancy Report

## Summary

This repository is a **single-schema reconstruction starter and local validation benchmark** around `schemas/user.schema.json`. It **does not** contain or reproduce the full-scale dataset reported in the manuscript.

## Discrepancy Table

| Manuscript Claim | Observed in Repository | Verification Status | Required Action |
|---|---|---|---|
| **294 schemas** | 1 schema (`schemas/user.schema.json`) | **NOT FOUND** | Supply the 293 remaining JSON Schema files with SHA-256 hashes, or revise the manuscript scope. |
| **117 public OpenAPI specifications** | 0 OpenAPI specs, source URLs, versions, or licenses | **NOT FOUND** | Add `provenance/apis.csv` (API name, URL, commit/version, license, retrieval date) or remove the claim. |
| **89,024 verified-invalid mutants** | Phase 1: 3; original Phase 2 backup: 6; updated Phase 2: 21 per validator | **NOT FOUND** | Supply original mutant payloads/seeded generator and raw outcomes, or report the actual count (`21` per validator). |
| **11,320 valid payloads** | Phase 1: 1; original Phase 2 backup: 1; updated Phase 2: 4 valid controls | **NOT FOUND** | Supply original valid payload corpus or report the actual count (`4` controls). |
| **4 validators (Ajv, Zod, Valibot, TypeBox)** | All 4 adapters run and produce verified metrics on `user.schema.json` | **PARTIALLY VERIFIED** | Clarify in manuscript that verified local artifacts cover 1 schema and `25` cases per validator. |

## Original Bug Identified in Historical Output

The preserved starter output (`results/phase2-results_backup.jsonl`) exhibited two critical validity issues:
1. TypeBox rejected all valid payloads with `"Unknown format 'email'"` because `@sinclair/typebox` ships with an empty `FormatRegistry`.
2. Timings were single-shot cold-start calls (`n = 1`) with no warm-up or compilation/validation separation.

Both issues are fixed in `phase2/` while preserving `results/phase2-results_backup.jsonl` and `outcomes_phase1_backup.jsonl` untouched.

## Recommended Manuscript Corrections

1. **If original 294-schema / 117-API artifacts exist externally**: Restore those authentic schemas, API provenance metadata, raw per-case JSONL logs, and table-generation scripts into this repository before citing it as the paper's full artifact.
2. **If original artifacts are unavailable**: Revise the manuscript to scope this repository accurately as a controlled methodological/exploratory benchmark on `user.schema.json` (or build and archive a newly curated, fully provenanced open-source corpus and re-run `npm run reproduce`).
