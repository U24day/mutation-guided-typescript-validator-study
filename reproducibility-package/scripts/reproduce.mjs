import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const repoRoot = path.resolve(pkgRoot, "..");

function runNode(relScript) {
  console.log(`\n==> Running ${relScript}`);
  execFileSync(process.execPath, [path.join(repoRoot, relScript)], {
    cwd: repoRoot,
    stdio: "inherit"
  });
}

runNode("phase2/runner.mjs");
runNode("reproducibility-package/scripts/generate-tables.mjs");
runNode("reproducibility-package/scripts/generate-figures.mjs");
runNode("reproducibility-package/scripts/build-manifest.mjs");

console.log("\nReproducibility pipeline completed successfully.");
