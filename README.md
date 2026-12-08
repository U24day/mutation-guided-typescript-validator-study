# Mutation-Guided Evaluation of Runtime Validation of API Payloads in TypeScript

**Author:** Uday Kumar Das  
**Affiliation:** Department of Information Technology, Arya College of Engineering, Jaipur, Rajasthan, India

## Overview
This repository is intended to host the replication materials for the manuscript evaluating Ajv, Zod, Valibot, and TypeBox on schema-derived API payload mutations.

## Included in this initial deposit
- `paper.pdf` — manuscript PDF.

## Replication materials status
The complete executable harness, corpus builder, schema list, environment lockfile, and raw per-mutant outcomes must be added before this repository can be described as a complete replication package. Do not claim these materials are present until they have been uploaded and checked.

## Study summary (as reported in manuscript)
- 294 retained schemas from 117 public OpenAPI descriptions
- 89,024 oracle-verified invalid mutants
- 11,320 valid payloads
- Four evaluated validators: Ajv, Zod, Valibot, TypeBox

## Reproducibility and limitations
The reported experiment uses a curated OpenAPI-derived schema corpus and synthetic payloads. The manuscript describes conversion adapters for Zod and Valibot; outcomes may depend on those adapters and configuration. Performance measurements were taken on a shared single-vCPU cloud VM and should be treated as indicative.

## Licensing
No license is asserted for third-party OpenAPI schemas or derived corpus data in this repository. Check each source specification's license and redistribution terms before uploading schemas or raw extracted data. For original code authored for this project, add an explicit license only after deciding which license you want to apply.

## Citation
A DOI and formal citation will be added after a versioned release is created through Zenodo.

## Contact
Uday Kumar Das
