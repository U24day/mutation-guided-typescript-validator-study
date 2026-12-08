import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  compileSchema as compileAjv,
  validatorId as ajvId
} from "./adapters/ajv.mjs";
import {
  compileSchema as compileZod,
  validatorId as zodId
} from "./adapters/zod.mjs";
import {
  compileSchema as compileValibot,
  validatorId as valibotId
} from "./adapters/valibot.mjs";
import {
  compileSchema as compileTypeBox,
  validatorId as typeboxId
} from "./adapters/typebox.mjs";
import { generateTestSuite } from "./mutation-engine.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const configPath = path.join(here, "config.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const packageJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")
);

let packageLock = null;
const lockPath = path.join(repoRoot, "package-lock.json");
if (fs.existsSync(lockPath)) {
  packageLock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
}

function sha256File(filePath) {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function getInstalledPackageVersion(pkgName) {
  const lockEntry = packageLock?.packages?.[`node_modules/${pkgName}`];
  return lockEntry?.version || packageJson.dependencies?.[pkgName] || "unknown";
}

function quantile(sorted, q) {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function summarizeNs(samplesNs, roundDecimals = 2) {
  if (!samplesNs.length) {
    return {
      samples: 0,
      minNs: 0,
      medianNs: 0,
      p95Ns: 0,
      meanNs: 0,
      maxNs: 0,
      iqrNs: 0
    };
  }
  const sorted = [...samplesNs].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / sorted.length;
  const q25 = quantile(sorted, 0.25);
  const q50 = quantile(sorted, 0.5);
  const q75 = quantile(sorted, 0.75);
  const q95 = quantile(sorted, 0.95);
  const factor = 10 ** roundDecimals;
  const r = n => Math.round(n * factor) / factor;

  return {
    samples: sorted.length,
    minNs: r(sorted[0]),
    medianNs: r(q50),
    p95Ns: r(q95),
    meanNs: r(mean),
    maxNs: r(sorted[sorted.length - 1]),
    iqrNs: r(q75 - q25)
  };
}

function classifyOutcome(expectedAccepted, actualAccepted) {
  if (expectedAccepted && actualAccepted) return "true_accept";
  if (expectedAccepted && !actualAccepted) return "false_reject";
  if (!expectedAccepted && !actualAccepted) return "true_reject";
  return "false_accept";
}

const schemaPath = path.resolve(here, config.schemaPath);
const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));

const outputPath = path.resolve(here, config.outputPath);
const summaryJsonPath = path.resolve(
  here,
  config.summaryJsonPath || "../results/phase2-summary.json"
);
const summaryCsvPath = path.resolve(
  here,
  config.summaryCsvPath || "../results/phase2-summary.csv"
);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.mkdirSync(path.dirname(summaryJsonPath), { recursive: true });
fs.mkdirSync(path.dirname(summaryCsvPath), { recursive: true });

const benchCfg = {
  compileWarmupRuns: config.benchmark?.compileWarmupRuns ?? 5,
  compileRuns: config.benchmark?.compileRuns ?? 50,
  validationWarmupIterations: config.benchmark?.validationWarmupIterations ?? 500,
  validationSamples: config.benchmark?.validationSamples ?? 200,
  validationBatchSize: config.benchmark?.validationBatchSize ?? 50
};

const runId = new Date().toISOString();
const cpus = os.cpus();
const environment = {
  nodeVersion: process.version,
  platform: process.platform,
  arch: process.arch,
  osRelease: os.release(),
  cpuModel: cpus[0]?.model || "unknown",
  cpuCount: cpus.length
};

const dependencies = {
  ajv: getInstalledPackageVersion("ajv"),
  "ajv-formats": getInstalledPackageVersion("ajv-formats"),
  zod: getInstalledPackageVersion("zod"),
  valibot: getInstalledPackageVersion("valibot"),
  "@sinclair/typebox": getInstalledPackageVersion("@sinclair/typebox")
};

const sourceHashes = {
  config: sha256File(configPath),
  schema: sha256File(schemaPath),
  runner: sha256File(path.join(here, "runner.mjs")),
  mutationEngine: sha256File(path.join(here, "mutation-engine.mjs")),
  adapters: {
    ajv: sha256File(path.join(here, "adapters/ajv.mjs")),
    zod: sha256File(path.join(here, "adapters/zod.mjs")),
    valibot: sha256File(path.join(here, "adapters/valibot.mjs")),
    typebox: sha256File(path.join(here, "adapters/typebox.mjs"))
  }
};

// Generate canonical test suite once so all validators receive identical payloads.
const testSuite = generateTestSuite(schema, config.validPayload);
const validCaseCount = testSuite.filter(c => c.expectedAccepted).length;
const invalidCaseCount = testSuite.filter(c => !c.expectedAccepted).length;

const metadataRecord = {
  recordType: "run_metadata",
  runId,
  timestamp: runId,
  schemaPath: path.relative(repoRoot, schemaPath),
  environment,
  dependencies,
  benchmarkConfig: benchCfg,
  sourceHashes,
  testSuiteSummary: {
    totalCases: testSuite.length,
    validCases: validCaseCount,
    invalidCases: invalidCaseCount,
    byMutationType: testSuite.reduce((acc, item) => {
      acc[item.mutationType] = (acc[item.mutationType] || 0) + 1;
      return acc;
    }, {})
  }
};

const adapters = [
  { id: ajvId, compile: compileAjv },
  { id: zodId, compile: compileZod },
  { id: valibotId, compile: compileValibot },
  { id: typeboxId, compile: compileTypeBox }
];

const jsonlRecords = [metadataRecord];
const validatorSummaries = [];
const perCaseComparison = new Map();

for (const tc of testSuite) {
  perCaseComparison.set(tc.mutationId, {
    mutationId: tc.mutationId,
    mutationType: tc.mutationType,
    expectedAccepted: tc.expectedAccepted,
    expectedCategory: tc.expectedCategory,
    results: {}
  });
}

for (const { id: validatorName, compile } of adapters) {
  let adapter = null;
  let compileError = null;
  const compileSamplesNs = [];

  try {
    for (let i = 0; i < benchCfg.compileWarmupRuns; i++) {
      adapter = compile(schema);
    }

    for (let i = 0; i < benchCfg.compileRuns; i++) {
      const start = process.hrtime.bigint();
      adapter = compile(schema);
      const elapsedNs = Number(process.hrtime.bigint() - start);
      compileSamplesNs.push(elapsedNs);
    }
  } catch (error) {
    compileError = error;
  }

  if (compileError || !adapter) {
    const errorRecord = {
      recordType: "compile_benchmark",
      runId,
      validator: validatorName,
      status: "compile_error",
      message: compileError?.message || "Unknown compile failure"
    };
    jsonlRecords.push(errorRecord);
    validatorSummaries.push({
      validator: validatorName,
      status: "compile_error",
      message: errorRecord.message
    });
    continue;
  }

  const compileStats = summarizeNs(compileSamplesNs);
  compileStats.warmupRuns = benchCfg.compileWarmupRuns;
  compileStats.throughputCompilesPerSec =
    compileStats.meanNs > 0
      ? Math.round((1e9 / compileStats.meanNs) * 100) / 100
      : 0;

  jsonlRecords.push({
    recordType: "compile_benchmark",
    runId,
    validator: validatorName,
    status: "ok",
    compileStats
  });

  let trueAccepts = 0;
  let falseRejects = 0;
  let trueRejects = 0;
  let falseAccepts = 0;
  let categoryMatchCount = 0;
  let validationErrorCount = 0;
  const errorCategoryCounts = {};
  const allSampleLatenciesNs = [];
  const validSampleLatenciesNs = [];
  const invalidSampleLatenciesNs = [];

  for (const item of testSuite) {
    const payloadCopy = structuredClone(item.payload);

    try {
      const correctnessResult = adapter.validate(payloadCopy);
      const outcomeType = classifyOutcome(
        item.expectedAccepted,
        correctnessResult.accepted
      );
      const correct = correctnessResult.accepted === item.expectedAccepted;

      if (outcomeType === "true_accept") trueAccepts++;
      else if (outcomeType === "false_reject") falseRejects++;
      else if (outcomeType === "true_reject") trueRejects++;
      else falseAccepts++;

      const observedCategories = [
        ...new Set(correctnessResult.errors.map(e => e.category))
      ];
      for (const err of correctnessResult.errors) {
        errorCategoryCounts[err.category] =
          (errorCategoryCounts[err.category] || 0) + 1;
      }

      const categoryMatched =
        item.expectedCategory === null
          ? correctnessResult.errors.length === 0
          : observedCategories.includes(item.expectedCategory);
      if (!item.expectedAccepted && categoryMatched) {
        categoryMatchCount++;
      }

      // Warm-up validations (consume result via sink to prevent V8 dead-code elimination)
      let sink = 0;
      for (let w = 0; w < benchCfg.validationWarmupIterations; w++) {
        if (adapter.validate(payloadCopy).accepted) sink++;
      }

      // Repeated batched latency measurements
      const sampleLatenciesNs = [];
      let totalBatchNs = 0;
      for (let s = 0; s < benchCfg.validationSamples; s++) {
        const start = process.hrtime.bigint();
        for (let b = 0; b < benchCfg.validationBatchSize; b++) {
          if (adapter.validate(payloadCopy).accepted) sink++;
        }
        const batchNs = Number(process.hrtime.bigint() - start);
        totalBatchNs += batchNs;
        const perCallNs = batchNs / benchCfg.validationBatchSize;
        sampleLatenciesNs.push(perCallNs);
        allSampleLatenciesNs.push(perCallNs);
        if (item.expectedAccepted) {
          validSampleLatenciesNs.push(perCallNs);
        } else {
          invalidSampleLatenciesNs.push(perCallNs);
        }
      }
      if (sink < 0) {
        console.log(sink);
      }

      const totalValidations =
        benchCfg.validationSamples * benchCfg.validationBatchSize;
      const latencyStats = summarizeNs(sampleLatenciesNs);
      const throughputOpsPerSec =
        totalBatchNs > 0
          ? Math.round((totalValidations / (totalBatchNs / 1e9)) * 100) / 100
          : 0;

      const caseRecord = {
        recordType: "case_result",
        runId,
        validator: validatorName,
        mutationId: item.mutationId,
        mutationType: item.mutationType,
        targetPath: item.targetPath,
        description: item.description,
        payload: item.payload,
        expectedAccepted: item.expectedAccepted,
        expectedCategory: item.expectedCategory,
        accepted: correctnessResult.accepted,
        outcomeType,
        correct,
        observedCategories,
        categoryMatched,
        errors: correctnessResult.errors,
        benchmark: {
          warmupIterations: benchCfg.validationWarmupIterations,
          samples: benchCfg.validationSamples,
          batchSize: benchCfg.validationBatchSize,
          totalValidations,
          ...latencyStats,
          throughputOpsPerSec
        },
        status: "ok"
      };

      jsonlRecords.push(caseRecord);
      perCaseComparison.get(item.mutationId).results[validatorName] = {
        accepted: correctnessResult.accepted,
        observedCategories,
        categoryMatched,
        medianNs: latencyStats.medianNs,
        p95Ns: latencyStats.p95Ns
      };
    } catch (error) {
      validationErrorCount++;
      jsonlRecords.push({
        recordType: "case_result",
        runId,
        validator: validatorName,
        mutationId: item.mutationId,
        mutationType: item.mutationType,
        targetPath: item.targetPath,
        expectedAccepted: item.expectedAccepted,
        expectedCategory: item.expectedCategory,
        status: "validation_error",
        message: error.message
      });
    }
  }

  const overallLatency = summarizeNs(allSampleLatenciesNs);
  const validLatency = summarizeNs(validSampleLatenciesNs);
  const invalidLatency = summarizeNs(invalidSampleLatenciesNs);
  const throughputOpsPerSec =
    overallLatency.meanNs > 0
      ? Math.round((1e9 / overallLatency.meanNs) * 100) / 100
      : 0;

  const round4 = n => Math.round(n * 10000) / 10000;
  const summary = {
    validator: validatorName,
    status: "ok",
    correctness: {
      totalCases: testSuite.length,
      validCases: validCaseCount,
      invalidCases: invalidCaseCount,
      trueAccepts,
      falseRejects,
      trueRejects,
      falseAccepts,
      validationErrors: validationErrorCount,
      accuracy: round4((trueAccepts + trueRejects) / testSuite.length),
      detectionRate:
        invalidCaseCount > 0 ? round4(trueRejects / invalidCaseCount) : 0,
      falseAcceptanceRate:
        invalidCaseCount > 0 ? round4(falseAccepts / invalidCaseCount) : 0,
      falseRejectionRate:
        validCaseCount > 0 ? round4(falseRejects / validCaseCount) : 0,
      categoryMatchCount,
      categoryMatchRate:
        invalidCaseCount > 0
          ? round4(categoryMatchCount / invalidCaseCount)
          : 0,
      errorCategoryCounts
    },
    compileStats,
    validationStats: {
      overall: {
        ...overallLatency,
        throughputOpsPerSec
      },
      validCases: validLatency,
      invalidCases: invalidLatency
    }
  };

  validatorSummaries.push(summary);
  jsonlRecords.push({
    recordType: "validator_summary",
    runId,
    ...summary
  });
}

const disagreements = [];
for (const entry of perCaseComparison.values()) {
  const acceptedValues = new Set(
    Object.values(entry.results).map(r => r.accepted)
  );
  const categoryMatchValues = new Set(
    Object.values(entry.results).map(r => r.categoryMatched)
  );
  if (acceptedValues.size > 1 || categoryMatchValues.size > 1) {
    disagreements.push(entry);
  }
}

fs.writeFileSync(
  outputPath,
  jsonlRecords.map(record => JSON.stringify(record)).join("\n") + "\n"
);

const summaryJson = {
  metadata: metadataRecord,
  validators: validatorSummaries,
  disagreements
};
fs.writeFileSync(summaryJsonPath, JSON.stringify(summaryJson, null, 2) + "\n");

const csvHeaders = [
  "validator",
  "status",
  "total_cases",
  "valid_cases",
  "invalid_cases",
  "true_accepts",
  "false_rejects",
  "true_rejects",
  "false_accepts",
  "accuracy",
  "detection_rate",
  "false_acceptance_rate",
  "false_rejection_rate",
  "category_match_rate",
  "compile_median_ns",
  "compile_p95_ns",
  "validation_median_ns",
  "validation_p95_ns",
  "validation_mean_ns",
  "throughput_ops_per_sec"
];

const csvRows = validatorSummaries.map(s => {
  if (s.status !== "ok") {
    return [s.validator, s.status, ...Array(csvHeaders.length - 2).fill("")].join(",");
  }
  return [
    s.validator,
    s.status,
    s.correctness.totalCases,
    s.correctness.validCases,
    s.correctness.invalidCases,
    s.correctness.trueAccepts,
    s.correctness.falseRejects,
    s.correctness.trueRejects,
    s.correctness.falseAccepts,
    s.correctness.accuracy,
    s.correctness.detectionRate,
    s.correctness.falseAcceptanceRate,
    s.correctness.falseRejectionRate,
    s.correctness.categoryMatchRate,
    s.compileStats.medianNs,
    s.compileStats.p95Ns,
    s.validationStats.overall.medianNs,
    s.validationStats.overall.p95Ns,
    s.validationStats.overall.meanNs,
    s.validationStats.overall.throughputOpsPerSec
  ].join(",");
});

fs.writeFileSync(
  summaryCsvPath,
  [csvHeaders.join(","), ...csvRows].join("\n") + "\n"
);

console.log(`Wrote ${jsonlRecords.length} JSONL records to ${outputPath}`);
console.log(`Wrote summary JSON to ${summaryJsonPath}`);
console.log(`Wrote summary CSV to ${summaryCsvPath}`);
