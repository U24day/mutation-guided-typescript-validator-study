# Methodology, Configuration, and Reproducibility

## 1. Environment & Dependency Requirements

- **Node.js**: `20+` (verified on `v22.14.0`, `darwin` `arm64`, Apple M1, 8 cores)
- **npm**: `11.3.0` (exact dependency lockfile in `package-lock.json`)
- **Evaluated Validators** (exact versions in `reproducibility-package/environment.json`):
  - `ajv@8.20.0` + `ajv-formats@3.0.1`
  - `zod@4.6.7`
  - `valibot@1.6.0`
  - `@sinclair/typebox@0.34.52`

## 2. Validator Configurations

All four adapters in `phase2/adapters/` translate a common JSON Schema draft-07 subset (`string`, `integer`, `number`, `boolean`, `array`, `object`, `required`, `additionalProperties`) and operate in **full error-collection mode**:

- **Ajv** (`phase2/adapters/ajv.mjs`): `new Ajv({ allErrors: true, strict: false, validateFormats: true })` with `addFormats(ajv)`. Each `compileSchema(schema)` call compiles a cloned schema and calls `ajv.removeSchema(schemaCopy)` so repeated compilation benchmarks do not hit Ajv's object-reference cache.
- **Zod** (`phase2/adapters/zod.mjs`): Uses `z.strictObject(shape)` when `additionalProperties === false`, `z.number().int()` for integers, `min`/`max` for both `integer` and `number`, `z.string().email()` for `email` format, and `safeParse(payload)`.
- **Valibot** (`phase2/adapters/valibot.mjs`): Uses `v.strictObject(entries)` when `additionalProperties === false`, `v.pipe(v.number(), v.integer(), ...)` for integers, `v.minValue`/`v.maxValue` for `integer` and `number`, `v.email()` for `email` format, and `v.safeParse(schema, payload)`.
- **TypeBox** (`phase2/adapters/typebox.mjs`): Registers an RFC/HTML5-aligned `email` regex (matching `ajv-formats`) in `FormatRegistry` prior to `TypeCompiler.Compile(...)`, avoiding the default empty `FormatRegistry` (`Unknown format 'email'`) failure, and collects all errors via `[...compiled.Errors(payload)]`.

## 3. Mutation Generation & Oracle Methodology

`phase2/mutation-engine.mjs` (`generateTestSuite`) uses **deterministic, rule-based single-fault mutations** (`randomSeed: null`, no stochastic PRNG):

- **Valid Controls (`expectedAccepted: true`)**:
  - Baseline payload (`phase2/config.json`)
  - Optional property omission (`valid_optional_omitted_*`)
  - Exact inclusive boundaries (`valid_boundary_minimum_*`, `valid_boundary_minlength_*`, etc.)
- **Single-Fault Mutants (`expectedAccepted: false`)**:
  - `missing_required`: Deletes each key listed in `schema.required`.
  - `wrong_type`: Replaces root object (`[]`, string) and property values with incompatible types (e.g., numeric strings and constraint-preserving floats such as `1.5` for `integer`, numbers/`null` for `string`).
  - `below_minimum` / `above_maximum`: Sets `minimum - 1` or `maximum + 1` for `integer`/`number` properties.
  - `below_minlength` / `above_maxlength`: Violates string length bounds only when single-fault isolation holds (guards against `minLength === 0` and format collisions).
  - `invalid_format`: Generates invalid `email` strings (`not-an-email`, `uday@`, `uday@localhost`, `uday name@example.com`) that still satisfy length bounds.
  - `additional_property`: Adds an unexpected key when `additionalProperties === false`.
- **Oracle & Error Categorization**: Every test case carries deterministic schema-derived ground truth (`expectedAccepted`, `expectedCategory`), and native validator errors are mapped to a shared taxonomy (`missing_required`, `invalid_type`, `range_violation`, `length_violation`, `format_violation`, `additional_properties`, `other`).

## 4. Performance Measurement Methodology

`phase2/runner.mjs` separates setup/compilation from runtime validation:

1. **Test Suite Isolation**: Generates the canonical test suite once before iterating over validators and passes fresh `structuredClone`d payloads to each validator.
2. **Compilation Benchmark**: `5` untimed warm-up compilations followed by `50` timed `compileSchema(schema)` calls via `process.hrtime.bigint()`.
3. **Validation Benchmark**: `500` untimed warm-up validations per `(validator, testCase)`, followed by `200` timed batches of `50` validations each (`10,000` timed validations per case; `250,000` per validator), consuming `.accepted` in a sink variable to prevent dead-code elimination and batching to keep `process.hrtime.bigint()` timer overhead below ~1%.
4. **Reported Statistics**: Descriptive statistics only (`min`, `median`, `p95`, `mean`, `max`, `iqr`, and throughput `ops/sec = totalValidations / elapsedSeconds`). No inferential hypothesis tests or statistical significance claims are made.

## 5. Exclusion Criteria & Known Limitations

- **Unsupported Schema Keywords**: Only the draft-07 subset implemented in `phase2/adapters/` is supported; unsupported types or string formats throw explicit errors rather than silently passing.
- **Single-Schema Local Scope**: Only `schemas/user.schema.json` is present in `schemas/`, so `number`, `boolean`, `array`, `maximum`, `maxLength`, and nested objects are not exercised in the current generated output.
- **Error-Collection vs. Boolean Fast-Path**: `typebox.mjs` uses `[...compiled.Errors(payload)]` for parity with full error-reporting modes (`allErrors: true` / `safeParse`); `compiled.Check(payload)` boolean fast-path latency is not benchmarked separately.
- **Non-JSON Values**: Ajv `8.20.0` accepts JS `Infinity` for `type: "integer"`, whereas Zod, Valibot, and TypeBox reject it; generated payloads are strictly JSON-serializable.
