import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["src", "public", "scripts", "index.html", "README.md", ".github"];
const skip = new Set(["node_modules", "dist", "foods.json"]);
const patterns = [
  /AIza[0-9A-Za-z_-]{20,}/,
  /BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY/,
  /ghp_[0-9A-Za-z]{20,}/,
  /xox[baprs]-/,
];

function walk(path, files = []) {
  const stat = statSync(path);
  if (stat.isDirectory()) {
    for (const name of readdirSync(path)) {
      if (skip.has(name)) continue;
      walk(join(path, name), files);
    }
    return files;
  }
  files.push(path);
  return files;
}

const hits = [];
for (const root of roots) {
  for (const file of walk(root)) {
    if (file.endsWith("foods.json")) continue;
    const text = readFileSync(file, "utf8");
    for (const pattern of patterns) {
      if (pattern.test(text)) hits.push(`${file} matches ${pattern}`);
    }
  }
}

if (hits.length) {
  console.error(hits.join("\n"));
  process.exit(1);
}
console.log("Secret scan: no API keys or private keys found in source.");
