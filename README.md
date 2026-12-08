# TypeScript API Runtime Validator Research — Starter Harness

This is a **reconstruction starter**, not the original experiment code and not a reproduction of the paper's reported results.

## Scope
- Read normalized JSON Schema files from `schemas/`
- Generate valid seed payloads (simple subset)
- Apply controlled single-fault mutations
- Validate using a pluggable JSON Schema oracle and validator adapters
- Export per-case JSONL outcomes for analysis

## Important
The paper's 294-schema corpus, 89,024 invalid mutants, 11,320 valid cases, and benchmark values are reported manuscript results. This starter does not reproduce or verify them. Results depend on schemas, exact validator versions, converter behavior, and oracle semantics.

## Requirements
Node.js 20+; install dependencies:
`npm install`

## Run

### Phase 1 (Ajv Starter Harness)
1. Put supported draft-07 schemas in `schemas/`.
2. `node harness.mjs` (or `npm run phase1`)
3. Output: `outcomes.jsonl`

### Phase 2 (Multi-Validator Mutation & Benchmark Harness)
1. Configure schema, baseline valid payload, and benchmark parameters in `phase2/config.json`.
2. Run the full reproduction pipeline (experiment + tables + figures + checksums):
   - `npm ci`
   - `npm run reproduce` (or individually: `npm run phase2`, `npm run tables`, `npm run figures`)
   - Verify checksums: `shasum -a 256 -c reproducibility-package/CHECKSUMS.sha256`
3. Outputs:
   - `results/phase2-results.jsonl` (metadata, compilation benchmarks, per-case results, validator summaries)
   - `results/phase2-summary.json` & `results/phase2-summary.csv`
   - `reproducibility-package/tables/*.csv` & `table-mapping.json`
   - `figures/*.svg`
   - `documentation/METHODOLOGY_AND_REPRODUCIBILITY.md` & `documentation/MANUSCRIPT_DISCREPANCIES.md`

The starter deliberately supports only a subset of JSON Schema. Unsupported keywords are logged or throw explicit errors; do not silently claim complete conformance.
