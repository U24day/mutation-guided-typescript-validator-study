# Mutation-Guided Evaluation of Runtime Validation of API Payloads in TypeScript

**Author:** Uday Kumar Das  
**Affiliation:** Department of Information Technology, Arya College of Engineering, Jaipur, Rajasthan, India

## Overview
This repository hosts the manuscript (`paper.pdf`) and the local executable starter/reconstruction benchmark evaluating **Ajv**, **Zod**, **Valibot**, and **TypeBox** on schema-derived API payload mutations.

> **Important Scientific Integrity Notice:** The executable code and datasets currently in this repository implement a **single-schema reconstruction starter and benchmark** (`schemas/user.schema.json`, 25 test cases per validator). They do **not** contain or reproduce the manuscript's reported **294 schemas, 117 public OpenAPI descriptions, 89,024 oracle-verified invalid mutants, or 11,320 valid payloads**. See [documentation/MANUSCRIPT_DISCREPANCIES.md](documentation/MANUSCRIPT_DISCREPANCIES.md) for the complete audit.

## Repository Contents

- `paper.pdf` — manuscript PDF (preserved from initial deposit `v1.0.0`).
- `schemas/user.schema.json` — supported draft-07 sample schema.
- `harness.mjs` (`harness_phase1_backup.mjs`) — Phase 1 Ajv-only starter harness (`outcomes.jsonl`, `outcomes_phase1_backup.jsonl`).
- `phase2/` — Multi-validator harness (`ajv`, `zod`, `valibot`, `typebox` adapters, schema-aware `mutation-engine.mjs`, `config.json`, and `runner.mjs`).
- `results/` — Preserved pre-fix backup (`phase2-results_backup.jsonl`) and regenerated Phase 2 outputs (`phase2-results.jsonl`, `phase2-summary.json`, `phase2-summary.csv`).
- `reproducibility-package/` — Self-contained table generator, environment/version manifest, provenance audit, and SHA-256 checksums.
- `figures/` — Generated SVG latency and throughput charts.
- `documentation/` — Methodology, configuration, limitations, and manuscript discrepancy report.

## Requirements & Reproduction Commands

Prerequisites: **Node.js 20+** (verified on `v22.14.0`) and **npm** (`11.3.0`).

```bash
# 1. Install exact pinned dependencies
npm ci

# 2. Run the full reproduction pipeline (experiment + tables + figures + manifest/checksums)
npm run reproduce

# Or run individual stages:
npm run phase1     # Phase 1 Ajv-only starter (writes outcomes.jsonl)
npm run phase2     # Phase 2 4-validator benchmark (writes results/)
npm run tables     # Recompute summary CSV tables and raw-to-table mapping
npm run figures    # Generate SVG charts in figures/

# 3. Verify cryptographic checksums
shasum -a 256 -c reproducibility-package/CHECKSUMS.sha256
```

## Study Summary (As Reported in Manuscript — Not Yet Archived in Repo)

- 294 retained schemas from 117 public OpenAPI descriptions (**missing from repository**)
- 89,024 oracle-verified invalid mutants (**missing from repository**)
- 11,320 valid payloads (**missing from repository**)
- Four evaluated validators: Ajv, Zod, Valibot, TypeBox (**verified locally on `user.schema.json`**)

See [documentation/METHODOLOGY_AND_REPRODUCIBILITY.md](documentation/METHODOLOGY_AND_REPRODUCIBILITY.md) and [documentation/MANUSCRIPT_DISCREPANCIES.md](documentation/MANUSCRIPT_DISCREPANCIES.md) for full details.

## Licensing

Original code and benchmark scripts authored in this repository are licensed under the **ISC License** ([LICENSE](LICENSE), matching `package.json`). No license is asserted for third-party OpenAPI schemas or external datasets not included in this repository.

## Citation

A DOI and formal citation will be added after a versioned release is created through Zenodo.
