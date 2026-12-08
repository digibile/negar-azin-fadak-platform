#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const [manifestFile, outDir] = process.argv.slice(2);
if (!manifestFile || !outDir) {
  console.error("Usage: node scripts/release/package-update.mjs <manifest.json> <output-dir>");
  process.exit(2);
}
const check = spawnSync(process.execPath, ["scripts/release/validate-manifest.mjs", manifestFile], { stdio: "inherit" });
if (check.status !== 0) process.exit(check.status ?? 1);

const root = fs.realpathSync(process.cwd());
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
fs.mkdirSync(outDir, { recursive: true });
const outputRoot = fs.realpathSync(outDir);
const stage = fs.mkdtempSync(path.join(outputRoot, ".naf-update-"));
const checksums = [];

function safeSource(relative) {
  if (typeof relative !== "string" || !relative || path.isAbsolute(relative) || relative.includes("\\") ||
      relative.split("/").some(part => part === ".." || part === "." || part === "")) {
    throw new Error("Unsafe relative path: " + relative);
  }
  const candidate = path.resolve(root, relative);
  if (!candidate.startsWith(root + path.sep)) throw new Error("Path escapes repository: " + relative);
  const stat = fs.lstatSync(candidate);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Only regular non-symlink files are allowed: " + relative);
  const real = fs.realpathSync(candidate);
  if (!real.startsWith(root + path.sep)) throw new Error("Resolved path escapes repository: " + relative);
  if (/(^|\/)(\.env($|\.)|node_modules|\.next|uploads?|media|backups?|logs?|\.git)(\/|$)|(^|\/)(id_rsa|.*\.pem|.*\.key)$/i.test(relative)) {
    throw new Error("Forbidden payload path: " + relative);
  }
  return real;
}
function copyPayload(relative, destination) {
  const source = safeSource(relative);
  const target = path.join(stage, destination);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  const digest = crypto.createHash("sha256").update(fs.readFileSync(source)).digest("hex");
  checksums.push(digest + "  " + destination.replaceAll(path.sep, "/"));
}
try {
  fs.mkdirSync(path.join(stage, "files"), { recursive: true });
  fs.mkdirSync(path.join(stage, "database", "migrations"), { recursive: true });
  for (const relative of manifest.payload.files) copyPayload(relative, path.join("files", relative));
  for (const relative of manifest.payload.migrations) copyPayload(relative, path.join("database", "migrations", path.basename(relative)));
  fs.writeFileSync(path.join(stage, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  fs.writeFileSync(path.join(stage, "release-notes.md"), String(manifest.releaseNotes || ("Release " + manifest.release.version)) + "\n");
  fs.writeFileSync(path.join(stage, "checksums.txt"), checksums.join("\n") + (checksums.length ? "\n" : ""));
  const archive = path.resolve(outputRoot, "negar-azin-fadak-update-" + manifest.release.version + ".zip");
  const zip = spawnSync("zip", ["-qr", archive, "."], { cwd: stage, stdio: "inherit" });
  if (zip.status !== 0) throw new Error("zip utility missing or failed");
  console.log("Created", archive, "with", manifest.payload.files.length, "files and", manifest.payload.migrations.length, "migrations.");
  console.log("This creates an archive only. It does not install or execute the update.");
} catch (error) {
  console.error("Package creation failed:", error.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
