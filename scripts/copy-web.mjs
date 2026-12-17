
import { mkdir, copyFile } from "node:fs/promises";

const files = [
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "sw.js",
  "icon.svg"
];

await mkdir("www", { recursive: true });

for (const file of files) {
  await copyFile(file, `www/${file}`);
}

console.log("HG QURAN: All web files copied successfully.");
