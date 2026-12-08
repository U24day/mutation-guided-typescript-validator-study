import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const repoRoot = path.resolve(pkgRoot, "..");

function sha256File(filePath) {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

function listFilesRecursive(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out.sort();
}

const packageJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package.json"), "utf8")
);
const lockJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "package-lock.json"), "utf8")
);
const summaryJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "results", "phase2-summary.json"), "utf8")
);

let npmVersion = "unknown";
try {
  npmVersion = execSync("npm -v", { encoding: "utf8" }).trim();
} catch {
  // Ignore if npm is unavailable on PATH
}

const environment = {
  capturedAt: new Date().toISOString(),
  nodeVersion: process.version,
  npmVersion,
  platform: process.platform,
  arch: process.arch,
  osRelease: os.release(),
  cpuModel: os.cpus()[0]?.model || "unknown",
  cpuCount: os.cpus().length,
  dependencies: {
    ajv: lockJson.packages?.["node_modules/ajv"]?.version || packageJson.dependencies.ajv,
    "ajv-formats":
      lockJson.packages?.["node_modules/ajv-formats"]?.version ||
      packageJson.dependencies["ajv-formats"],
    zod: lockJson.packages?.["node_modules/zod"]?.version || packageJson.dependencies.zod,
    valibot:
      lockJson.packages?.["node_modules/valibot"]?.version ||
      packageJson.dependencies.valibot,
    "@sinclair/typebox":
      lockJson.packages?.["node_modules/@sinclair/typebox"]?.version ||
      packageJson.dependencies["@sinclair/typebox"]
  }
};

fs.writeFileSync(
  path.join(pkgRoot, "environment.json"),
  JSON.stringify(environment, null, 2) + "\n"
);

const trackedRepoFiles = [
  ".gitignore",
  "LICENSE",
  "README.md",
  "paper.pdf",
  "package.json",
  "package-lock.json",
  "harness.mjs",
  "harness_phase1_backup.mjs",
  "outcomes.jsonl",
  "outcomes_phase1_backup.jsonl",
  "documentation/METHODOLOGY_AND_REPRODUCIBILITY.md",
  "documentation/MANUSCRIPT_DISCREPANCIES.md",
  "figures/compile_latency_ns.svg",
  "figures/throughput_ops_sec.svg",
  "figures/validation_latency_ns.svg",
  "schemas/user.schema.json",
  "phase2/config.json",
  "phase2/mutation-engine.mjs",
  "phase2/runner.mjs",
  "phase2/adapters/ajv.mjs",
  "phase2/adapters/zod.mjs",
  "phase2/adapters/valibot.mjs",
  "phase2/adapters/typebox.mjs",
  "results/phase2-results.jsonl",
  "results/phase2-results_backup.jsonl",
  "results/phase2-summary.json",
  "results/phase2-summary.csv"
].filter(rel => fs.existsSync(path.join(repoRoot, rel)));

const pkgFiles = listFilesRecursive(pkgRoot)
  .map(abs => path.relative(repoRoot, abs))
  .filter(
    rel =>
      rel !== "reproducibility-package/manifest.json" &&
      rel !== "reproducibility-package/CHECKSUMS.sha256"
  );

const allTracked = [...new Set([...trackedRepoFiles, ...pkgFiles])].sort();

const fileEntries = allTracked.map(rel => {
  const abs = path.join(repoRoot, rel);
  const stat = fs.statSync(abs);
  return {
    path: rel,
    bytes: stat.size,
    sha256: sha256File(abs)
  };
});

const manifest = {
  artifactTitle:
    "Mutation-Guided Evaluation of Runtime Validation of API Payloads in TypeScript",
  artifactVersion: "1.0.1-draft",
  publicationStatus: "NOT_PUBLISHED_LOCAL_DRAFT",
  generatedAt: new Date().toISOString(),
  latestRunId: summaryJson.metadata?.runId ?? null,
  scopeNote:
    "Reproduces only the single-schema local starter benchmark (schemas/user.schema.json). Does NOT contain or reproduce the manuscript's 294-schema / 117-API / 89,024-mutant / 11,320-valid-payload corpus.",
  manuscriptAuditStatus: {
    rawPerCaseOutcomes: {
      manuscriptCorpus: "MISSING",
      localStarter: "PARTIALLY_VERIFIED"
    },
    exactCommandsAndEnvironment: {
      manuscriptCorpus: "MISSING",
      localStarter: "PARTIALLY_VERIFIED"
    },
    executableRegenerationScripts: {
      manuscriptTables: "MISSING",
      localStarterAndSummaryTables: "PARTIALLY_VERIFIED"
    },
    provenanceMetadataAndSeeds: {
      manuscriptCorpus: "MISSING",
      localStarter: "PARTIALLY_VERIFIED"
    },
    rawToTableMapping: {
      manuscriptTables: "MISSING",
      localPackageTables: "VERIFIED"
    }
  },
  provenance: {
    randomSeed: null,
    generationMode: "deterministic_rule_based",
    schemasIncluded: [
      {
        schemaId: "schemas/user.schema.json",
        $id: null,
        sourceApi: "MISSING_FROM_STARTER_REPO",
        sourceUrl: null,
        sha256: sha256File(path.join(repoRoot, "schemas/user.schema.json"))
      }
    ],
    missingFromRepository: [
      "293 remaining JSON Schema files (294 claimed in manuscript)",
      "117 source API identifiers, URLs, versions, and retrieval timestamps",
      "11,320 valid baseline/corpus payloads",
      "89,024 verified-invalid mutant payloads and per-case outcomes",
      "Original manuscript table/figure generation scripts and raw-to-table mapping"
    ]
  },
  environment,
  files: fileEntries
};

fs.writeFileSync(
  path.join(pkgRoot, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n"
);

const checksumLines = fileEntries
  .concat([
    {
      path: "reproducibility-package/manifest.json",
      sha256: sha256File(path.join(pkgRoot, "manifest.json"))
    }
  ])
  .map(entry => `${entry.sha256}  ${entry.path}`);

fs.writeFileSync(
  path.join(pkgRoot, "CHECKSUMS.sha256"),
  checksumLines.join("\n") + "\n"
);

console.log(
  `Wrote manifest.json (${manifest.files.length} tracked files) and CHECKSUMS.sha256`
);
