import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, "www");

const files = [
  "index.html",
  "styles.css",
  "manifest.webmanifest",
  "sw.js",
  "icon.svg"
];

if (!fs.existsSync(output)) {
  fs.mkdirSync(output, { recursive: true });
}

for (const file of files) {
  const source = path.join(root, file);
  const destination = path.join(output, file);

  if (!fs.existsSync(source)) {
    console.warn(`Missing file: ${file}`);
    continue;
  }

  fs.copyFileSync(source, destination);
  console.log(`Copied: ${file}`);
}

console.log("HG QURAN web files copied successfully.");
