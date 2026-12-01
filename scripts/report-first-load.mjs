import fs from "node:fs";
import path from "node:path";

const statsPath = path.join(process.cwd(), ".next", "diagnostics", "route-bundle-stats.json");
if (!fs.existsSync(statsPath)) {
  console.error("Run npm run build first.");
  process.exit(1);
}
const stats = JSON.parse(fs.readFileSync(statsPath, "utf8"));
const route = process.argv[2] ?? "/";
const row = stats.find((entry) => entry.route === route);
if (!row) {
  console.error("Unknown route:", route);
  process.exit(1);
}
console.log(`${route} first-load JS (uncompressed): ${Math.round(row.firstLoadUncompressedJsBytes / 1024)} KiB`);
console.log("Chunks (01*/107* are usually React/Next runtime shared across routes):");
for (const chunk of row.firstLoadChunkPaths) {
  const name = path.basename(chunk);
  const file = path.join(process.cwd(), ".next", "static", "chunks", name);
  const kb = fs.existsSync(file) ? Math.round(fs.statSync(file).size / 1024) : "?";
  console.log(`  ${name}  ~${kb} KiB`);
}