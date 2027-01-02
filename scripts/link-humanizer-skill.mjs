/**
 * One Humanizer tree: real files in .agents/skills/humanizer.
 * .cursor/skills/humanizer is a junction/symlink. Re-run after skill updates.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const canonical = path.join(root, ".agents", "skills", "humanizer");
const linkPath = path.join(root, ".cursor", "skills", "humanizer");

function exists(p) {
  try {
    fs.lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

function isLink(p) {
  return exists(p) && fs.lstatSync(p).isSymbolicLink();
}

function removeLink(p) {
  fs.rmSync(p);
}

function removeRealDir(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(from, to) {
  fs.cpSync(from, to, { recursive: true, force: true });
}

function ensureCanonical() {
  if (exists(canonical) && fs.lstatSync(canonical).isDirectory() && !isLink(canonical)) {
    return;
  }
  if (exists(linkPath) && fs.lstatSync(linkPath).isDirectory() && !isLink(linkPath)) {
    fs.mkdirSync(path.dirname(canonical), { recursive: true });
    fs.renameSync(linkPath, canonical);
    return;
  }
  throw new Error("humanizer skill missing at .agents/skills/humanizer");
}

function linkPointsAtCanonical() {
  if (!isLink(linkPath)) return false;
  try {
    const resolved = fs.realpathSync(linkPath);
    return path.resolve(resolved) === path.resolve(canonical);
  } catch {
    // Windows junctions can arrive in Linux deployment archives as broken links.
    return false;
  }
}

function makeLink() {
  fs.mkdirSync(path.dirname(linkPath), { recursive: true });
  if (exists(linkPath)) {
    if (isLink(linkPath)) removeLink(linkPath);
    else removeRealDir(linkPath);
  }
  const type = process.platform === "win32" ? "junction" : "dir";
  const target = process.platform === "win32" ? canonical : path.relative(path.dirname(linkPath), canonical);
  fs.symlinkSync(target, linkPath, type);
}

ensureCanonical();

if (exists(linkPath) && !isLink(linkPath) && fs.lstatSync(linkPath).isDirectory()) {
  copyDir(linkPath, canonical);
}

if (!linkPointsAtCanonical()) makeLink();

assert.equal(linkPointsAtCanonical(), true);
assert.equal(
  fs.readFileSync(path.join(linkPath, "SKILL.md"), "utf8"),
  fs.readFileSync(path.join(canonical, "SKILL.md"), "utf8"),
);
