# Reproducibility Package (Local Starter Draft v1.0.1-draft)

> **Important Scientific Integrity Notice:** This package does **not** contain or reproduce the manuscript's reported **294 schemas, 117 APIs, 89,024 verified-invalid mutants, or 11,320 valid payloads**. It packages and makes fully reproducible the **local 1-schema reconstruction experiment** (`schemas/user.schema.json`) while explicitly documenting the missing corpus and provenance artifacts required for a complete Zenodo `v1.0.1` release.

## Contents

- `raw/`: Preserved snapshots of raw JSONL outputs (`phase2-results.jsonl`, `phase2-results_backup.jsonl`, `outcomes.jsonl`).
- `scripts/reproduce.mjs`: End-to-end pipeline that executes the benchmark, regenerates all tables from raw JSONL, and updates `manifest.json`, `environment.json`, and `CHECKSUMS.sha256`.
- `scripts/generate-tables.mjs`: Independently recomputes summary tables from `results/phase2-results.jsonl` and generates `tables/table-mapping.json`.
- `scripts/build-manifest.mjs`: Captures Node.js, npm, OS, CPU, exact dependency versions (`package-lock.json`), SHA-256 checksums, and provenance status.
- `tables/`:
  - `table1_validator_summary.csv`: Correctness, compilation, and validation latency/throughput per validator.
  - `table2_operator_breakdown.csv`: Correctness and latency broken down by mutation operator and validator.
  - `table3_manuscript_comparison.csv`: Direct comparison between manuscript claims and observed artifacts.
  - `table-mapping.json`: Field-by-field mapping from raw JSONL records to every table column.
- `environment.json`: Runtime and dependency versions from the last reproduction run.
- `manifest.json` & `CHECKSUMS.sha256`: Machine-readable inventory and cryptographic hashes.

## Exact Reproduction Commands

Prerequisites: Node.js 20+ (verified on `v22.14.0`) and npm.

```bash
npm ci
npm run reproduce
```

To verify file integrity after running:

```bash
shasum -a 256 -c reproducibility-package/CHECKSUMS.sha256
```

## Remaining Gaps Before Publishing Zenodo v1.0.1

Before publishing a Zenodo `v1.0.1` release that supports the manuscript's full claims, the authors must supply:
1. All **294 JSON Schemas** and a **117-API source manifest** (API name, source URL, version/commit SHA, license, retrieval date).
2. The **11,320 valid payloads** and **89,024 verified-invalid mutants** (or deterministic generator + fixed PRNG seeds) with raw per-case JSONL outcomes across all four validators.
3. The original **manuscript table/figure generation scripts** mapping those raw outcomes to every table, figure, and statistic in the paper.
