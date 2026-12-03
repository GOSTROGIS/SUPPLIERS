/* Runner: node scrapers/run.js <supplier-id|all> [slice]
   Each scraper module exports run(slice). "all" runs every scraper once. */
"use strict";
const SCRAPERS = {
  "ameleco": "./ameleco",
  "gescan": "./gescan",
  "refrigerative-supply-limited-rsl": "./rsl"
};
async function main() {
  const which = process.argv[2] || "all";
  const slice = process.argv[3] ? parseInt(process.argv[3], 10) : undefined;
  const ids = which === "all" ? Object.keys(SCRAPERS) : [which];
  for (const id of ids) {
    if (!SCRAPERS[id]) { console.error("unknown scraper: " + id); process.exitCode = 1; continue; }
    console.log("=== " + id + " ===");
    await require(SCRAPERS[id]).run(slice);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
