import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const jsonFiles = [
  "contracts.json",
  "openapi.json",
  "package.json",
  "vercel.json",
  ".well-known/agent.json",
];

let failed = false;

for (const rel of jsonFiles) {
  const full = path.join(root, rel);
  try {
    const raw = fs.readFileSync(full, "utf8");
    JSON.parse(raw);
    console.log(`OK JSON: ${rel}`);
  } catch (err) {
    console.error(`FAIL JSON: ${rel} -> ${err.message}`);
    failed = true;
  }
}

for (const reqFile of ["llms.txt", "index.html", "README.md", "LICENSE", "SECURITY.md", "ori-logo.png", "ori-logo-32.png"]) {
  const full = path.join(root, reqFile);
  if (!fs.existsSync(full)) {
    console.error(`FAIL MISSING: ${reqFile}`);
    failed = true;
  } else {
    console.log(`OK FILE: ${reqFile}`);
  }
}

if (failed) {
  process.exit(1);
}
console.log("All ORI Sovereign Portal integrity checks passed.");
