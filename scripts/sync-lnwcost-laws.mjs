/**
 * Sync AGENTS.md → .cursor/rules/lnwcost-laws.mdc for Grok Build (alwaysApply).
 * Edit AGENTS.md only; run `npm run laws:sync` or rely on postinstall.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const agentsPath = path.join(root, "AGENTS.md");
const outPath = path.join(root, ".cursor", "rules", "lnwcost-laws.mdc");

const BEGIN = "<!-- BEGIN:nextjs-agent-rules -->";
const END = "<!-- END:nextjs-agent-rules -->";

function bodyFromAgents(source) {
  const start = source.indexOf(END);
  assert(start !== -1, "AGENTS.md missing nextjs-agent-rules END marker");
  return source.slice(start + END.length).replace(/^\s*/, "");
}

function buildMdc(body) {
  return `---
description: กฎหลัก Lnwcost สำหรับ Grok Build — บังคับทุกงาน (สร้างจาก AGENTS.md)
globs:
alwaysApply: true
---

<!-- generated:scripts/sync-lnwcost-laws.mjs — ห้ามแก้มือ แก้ที่ AGENTS.md แล้วรัน npm run laws:sync -->

${body}`;
}

const agents = fs.readFileSync(agentsPath, "utf8");
assert(agents.includes(BEGIN) && agents.includes(END), "AGENTS.md missing nextjs-agent-rules markers");
const next = buildMdc(bodyFromAgents(agents));

if (process.argv.includes("--check")) {
  const current = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : "";
  if (current !== next) {
    console.error("lnwcost-laws.mdc out of date — run: npm run laws:sync");
    process.exit(1);
  }
  process.exit(0);
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, next, "utf8");