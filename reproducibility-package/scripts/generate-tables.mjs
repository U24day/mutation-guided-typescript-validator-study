import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const repoRoot = path.resolve(pkgRoot, "..");

const rawPhase2Path = path.join(repoRoot, "results", "phase2-results.jsonl");
const rawPhase2BackupPath = path.join(
  repoRoot,
  "results",
  "phase2-results_backup.jsonl"
);
const rawPhase1Path = path.join(repoRoot, "outcomes.jsonl");
const tablesDir = path.join(pkgRoot, "tables");
const rawCopyDir = path.join(pkgRoot, "raw");

fs.mkdirSync(tablesDir, { recursive: true });
fs.mkdirSync(rawCopyDir, { recursive: true });

// Preserve copies of raw outputs inside the self-contained package without
// altering or deleting the original files.
for (const src of [rawPhase2Path, rawPhase2BackupPath, rawPhase1Path]) {
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(rawCopyDir, path.basename(src)));
  }
}

function readJsonl(filePath) {
  return fs
    .readFileSync(filePath, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map(line => JSON.parse(line));
}

function round(n, decimals = 4) {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function toCsv(headers, rows) {
  const esc = val => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  return (
    [
      headers.map(esc).join(","),
      ...rows.map(row => headers.map(h => esc(row[h])).join(","))
    ].join("\n") + "\n"
  );
}

const records = readJsonl(rawPhase2Path);
const runMetadata = records.find(r => r.recordType === "run_metadata");
const compileRecords = records.filter(r => r.recordType === "compile_benchmark");
const caseRecords = records.filter(r => r.recordType === "case_result");
const summaryRecords = records.filter(
  r => r.recordType === "validator_summary"
);

// 1. Recompute Table 1: Validator Summary directly from raw compile + case records
const validators = [...new Set(caseRecords.map(r => r.validator))];
const validatorSummaryRows = [];

for (const validator of validators) {
  const vCases = caseRecords.filter(r => r.validator === validator);
  const vCompile = compileRecords.find(r => r.validator === validator);
  const vSummary = summaryRecords.find(r => r.validator === validator);

  const validCases = vCases.filter(r => r.expectedAccepted === true);
  const invalidCases = vCases.filter(r => r.expectedAccepted === false);

  const trueAccepts = validCases.filter(r => r.accepted === true).length;
  const falseRejects = validCases.filter(r => r.accepted === false).length;
  const trueRejects = invalidCases.filter(r => r.accepted === false).length;
  const falseAccepts = invalidCases.filter(r => r.accepted === true).length;
  const categoryMatches = invalidCases.filter(r => r.categoryMatched).length;

  const caseMedians = vCases.map(r => r.benchmark.medianNs);
  const caseP95s = vCases.map(r => r.benchmark.p95Ns);
  const caseMeans = vCases.map(r => r.benchmark.meanNs);
  const pooledMeanNs =
    caseMeans.reduce((a, b) => a + b, 0) / (caseMeans.length || 1);

  validatorSummaryRows.push({
    validator,
    total_cases: vCases.length,
    valid_cases: validCases.length,
    invalid_cases: invalidCases.length,
    true_accepts: trueAccepts,
    false_rejects: falseRejects,
    true_rejects: trueRejects,
    false_accepts: falseAccepts,
    accuracy: round((trueAccepts + trueRejects) / vCases.length, 4),
    detection_rate: round(trueRejects / invalidCases.length, 4),
    false_acceptance_rate: round(falseAccepts / invalidCases.length, 4),
    false_rejection_rate: round(falseRejects / validCases.length, 4),
    category_match_rate: round(categoryMatches / invalidCases.length, 4),
    compile_median_ns: vCompile?.compileStats?.medianNs ?? "",
    compile_p95_ns: vCompile?.compileStats?.p95Ns ?? "",
    case_median_of_medians_ns: round(median(caseMedians), 2),
    case_median_of_p95s_ns: round(median(caseP95s), 2),
    pooled_summary_median_ns: vSummary?.validationStats?.overall?.medianNs ?? "",
    pooled_summary_p95_ns: vSummary?.validationStats?.overall?.p95Ns ?? "",
    pooled_mean_ns: round(pooledMeanNs, 2),
    throughput_ops_per_sec: round(1e9 / pooledMeanNs, 2)
  });
}

const table1Headers = Object.keys(validatorSummaryRows[0] || {});
fs.writeFileSync(
  path.join(tablesDir, "table1_validator_summary.csv"),
  toCsv(table1Headers, validatorSummaryRows)
);

// 2. Recompute Table 2: Per-Mutation-Operator Breakdown
const mutationTypes = [...new Set(caseRecords.map(r => r.mutationType))];
const operatorRows = [];

for (const mutationType of mutationTypes) {
  for (const validator of validators) {
    const subset = caseRecords.filter(
      r => r.validator === validator && r.mutationType === mutationType
    );
    const correctCount = subset.filter(r => r.correct).length;
    const categoryMatchCount = subset.filter(r => r.categoryMatched).length;
    const medianNs = median(subset.map(r => r.benchmark.medianNs));
    const p95Ns = median(subset.map(r => r.benchmark.p95Ns));

    operatorRows.push({
      mutation_type: mutationType,
      validator,
      cases: subset.length,
      expected_accepted: subset[0]?.expectedAccepted,
      correct_count: correctCount,
      correctness_rate: round(correctCount / subset.length, 4),
      category_match_count: categoryMatchCount,
      median_latency_ns: round(medianNs, 2),
      median_p95_latency_ns: round(p95Ns, 2)
    });
  }
}

const table2Headers = Object.keys(operatorRows[0] || {});
fs.writeFileSync(
  path.join(tablesDir, "table2_operator_breakdown.csv"),
  toCsv(table2Headers, operatorRows)
);

// 3. Recompute Table 3: Manuscript Claims vs. Actual Artifact Comparison
const schemasDir = path.join(repoRoot, "schemas");
const schemaFiles = fs.existsSync(schemasDir)
  ? fs.readdirSync(schemasDir).filter(f => f.endsWith(".json"))
  : [];
const phase1Records = fs.existsSync(rawPhase1Path)
  ? readJsonl(rawPhase1Path)
  : [];
const phase2BackupRecords = fs.existsSync(rawPhase2BackupPath)
  ? readJsonl(rawPhase2BackupPath)
  : [];

const phase1Valid = phase1Records.filter(
  r => r.kind === "generated_baseline"
).length;
const phase1Mutants = phase1Records.filter(r => r.kind === "mutant").length;

const backupAjvCases = phase2BackupRecords.filter(r => r.validator === "ajv");
const backupValid = backupAjvCases.filter(
  r => r.mutationType === "valid"
).length;
const backupMutants = backupAjvCases.filter(
  r => r.mutationType !== "valid"
).length;

const comparisonRows = [
  {
    metric: "Schemas count",
    manuscript_reported: 294,
    phase1_observed: schemaFiles.length,
    phase2_backup_observed: schemaFiles.length,
    phase2_regenerated_observed: schemaFiles.length,
    status: "DISCREPANCY_MISSING_CORPUS"
  },
  {
    metric: "Source APIs count",
    manuscript_reported: 117,
    phase1_observed: 0,
    phase2_backup_observed: 0,
    phase2_regenerated_observed: 0,
    status: "DISCREPANCY_MISSING_API_PROVENANCE"
  },
  {
    metric: "Valid payloads per run",
    manuscript_reported: 11320,
    phase1_observed: phase1Valid,
    phase2_backup_observed: backupValid,
    phase2_regenerated_observed:
      runMetadata?.testSuiteSummary?.validCases ?? 0,
    status: "DISCREPANCY_MISSING_PAYLOADS"
  },
  {
    metric: "Invalid mutants per validator",
    manuscript_reported: 89024,
    phase1_observed: phase1Mutants,
    phase2_backup_observed: backupMutants,
    phase2_regenerated_observed:
      runMetadata?.testSuiteSummary?.invalidCases ?? 0,
    status: "DISCREPANCY_MISSING_MUTANTS"
  },
  {
    metric: "Validators evaluated",
    manuscript_reported: "4 (Ajv, Zod, Valibot, TypeBox)",
    phase1_observed: "1 (ajv)",
    phase2_backup_observed: "4 (typebox broken on email)",
    phase2_regenerated_observed: String(validators.length),
    status: "VERIFIED_LOCAL_4_VALIDATORS"
  }
];

const table3Headers = Object.keys(comparisonRows[0]);
fs.writeFileSync(
  path.join(tablesDir, "table3_manuscript_comparison.csv"),
  toCsv(table3Headers, comparisonRows)
);

// 4. Write explicit traceability mapping from raw JSONL to every table/metric
const tableMapping = {
  rawSource: "raw/phase2-results.jsonl",
  runId: runMetadata?.runId ?? null,
  tables: {
    "tables/table1_validator_summary.csv": {
      sourceRecordTypes: ["compile_benchmark", "case_result", "validator_summary"],
      groupBy: "validator",
      fields: {
        total_cases: "count(case_result where validator == V)",
        valid_cases: "count(case_result where expectedAccepted == true)",
        invalid_cases: "count(case_result where expectedAccepted == false)",
        true_accepts: "count(case_result where expectedAccepted == true && accepted == true)",
        false_rejects: "count(case_result where expectedAccepted == true && accepted == false)",
        true_rejects: "count(case_result where expectedAccepted == false && accepted == false)",
        false_accepts: "count(case_result where expectedAccepted == false && accepted == true)",
        accuracy: "(true_accepts + true_rejects) / total_cases",
        detection_rate: "true_rejects / invalid_cases",
        false_acceptance_rate: "false_accepts / invalid_cases",
        false_rejection_rate: "false_rejects / valid_cases",
        category_match_rate: "count(invalid case_result where categoryMatched == true) / invalid_cases",
        compile_median_ns: "compile_benchmark.compileStats.medianNs",
        compile_p95_ns: "compile_benchmark.compileStats.p95Ns",
        case_median_of_medians_ns: "median(case_result.benchmark.medianNs)",
        case_median_of_p95s_ns: "median(case_result.benchmark.p95Ns)",
        pooled_summary_median_ns: "validator_summary.validationStats.overall.medianNs",
        pooled_summary_p95_ns: "validator_summary.validationStats.overall.p95Ns",
        pooled_mean_ns: "mean(case_result.benchmark.meanNs)",
        throughput_ops_per_sec: "1e9 / pooled_mean_ns"
      }
    },
    "tables/table2_operator_breakdown.csv": {
      sourceRecordTypes: ["case_result"],
      groupBy: ["mutationType", "validator"],
      fields: {
        cases: "count(case_result)",
        correct_count: "count(case_result where correct == true)",
        correctness_rate: "correct_count / cases",
        category_match_count: "count(case_result where categoryMatched == true)",
        median_latency_ns: "median(case_result.benchmark.medianNs)",
        median_p95_latency_ns: "median(case_result.benchmark.p95Ns)"
      }
    },
    "tables/table3_manuscript_comparison.csv": {
      sourceRecordTypes: ["run_metadata", "outcomes.jsonl", "phase2-results_backup.jsonl"],
      description: "Compares reported manuscript scale (294 schemas, 117 APIs, 89,024 mutants, 11,320 valid payloads) against observed repository artifacts."
    }
  }
};

fs.writeFileSync(
  path.join(tablesDir, "table-mapping.json"),
  JSON.stringify(tableMapping, null, 2) + "\n"
);

console.log("Generated tables and mapping in reproducibility-package/tables/");
