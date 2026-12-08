import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(here, "..");
const repoRoot = path.resolve(pkgRoot, "..");
const tablesDir = path.join(pkgRoot, "tables");
const figuresDir = path.join(repoRoot, "figures");

fs.mkdirSync(figuresDir, { recursive: true });

function parseCsv(filePath) {
  const lines = fs.readFileSync(filePath, "utf8").trim().split("\n");
  const headers = lines[0].split(",");
  return lines.slice(1).map(line => {
    const cols = line.split(",");
    const row = {};
    headers.forEach((h, i) => {
      row[h] = cols[i];
    });
    return row;
  });
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHorizontalBarSvg({ title, subtitle, unit, rows, valueKey, colorMap }) {
  const width = 760;
  const left = 110;
  const right = 130;
  const top = 74;
  const barHeight = 32;
  const gap = 18;
  const chartW = width - left - right;
  const height = top + rows.length * (barHeight + gap) + 40;

  const maxVal = Math.max(...rows.map(r => Number(r[valueKey]) || 0), 1);

  const bars = rows
    .map((r, i) => {
      const val = Number(r[valueKey]) || 0;
      const barW = Math.max(2, (val / maxVal) * chartW);
      const y = top + i * (barHeight + gap);
      const fill = colorMap[r.validator] || "#3b82f6";
      const label = val.toLocaleString("en-US", { maximumFractionDigits: 2 });

      return `
  <text x="${left - 12}" y="${y + 21}" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="600" fill="#1e293b">${escapeXml(r.validator)}</text>
  <rect x="${left}" y="${y}" width="${barW.toFixed(1)}" height="${barHeight}" rx="4" fill="${fill}" />
  <text x="${(left + barW + 8).toFixed(1)}" y="${y + 21}" font-family="system-ui, -apple-system, sans-serif" font-size="13" fill="#334155">${escapeXml(label)} ${escapeXml(unit)}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#ffffff" />
  <text x="24" y="32" font-family="system-ui, -apple-system, sans-serif" font-size="17" font-weight="700" fill="#0f172a">${escapeXml(title)}</text>
  <text x="24" y="52" font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="#64748b">${escapeXml(subtitle)}</text>
  <line x1="${left}" y1="${top - 8}" x2="${left}" y2="${height - 28}" stroke="#cbd5e1" stroke-width="1" />${bars}
</svg>
`;
}

const table1 = parseCsv(path.join(tablesDir, "table1_validator_summary.csv"));

const colors = {
  ajv: "#2563eb",
  zod: "#7c3aed",
  valibot: "#059669",
  typebox: "#d97706"
};

fs.writeFileSync(
  path.join(figuresDir, "validation_latency_ns.svg"),
  buildHorizontalBarSvg({
    title: "Pooled Validation Median Latency (Lower is Faster)",
    subtitle: "schemas/user.schema.json | 25 cases x 10,000 timed validations per case",
    unit: "ns",
    rows: table1,
    valueKey: "pooled_summary_median_ns",
    colorMap: colors
  })
);

fs.writeFileSync(
  path.join(figuresDir, "compile_latency_ns.svg"),
  buildHorizontalBarSvg({
    title: "Schema Compilation Median Latency (Lower is Faster)",
    subtitle: "schemas/user.schema.json | 5 warm-ups + 50 timed compilations",
    unit: "ns",
    rows: table1,
    valueKey: "compile_median_ns",
    colorMap: colors
  })
);

fs.writeFileSync(
  path.join(figuresDir, "throughput_ops_sec.svg"),
  buildHorizontalBarSvg({
    title: "Validation Throughput (Higher is Faster)",
    subtitle: "schemas/user.schema.json | Full error-collection mode",
    unit: "ops/s",
    rows: table1,
    valueKey: "throughput_ops_per_sec",
    colorMap: colors
  })
);

console.log("Generated SVG figures in figures/");
