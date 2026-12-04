/* Runner: node scrapers/run.js <supplier-id|all> [slice]
   Each scraper module exports run(slice). Keys are the DIRECTORY ids from
   data/suppliers.json (the items feed keys on them); short aliases are
   accepted for convenience. "all" runs every scraper once. */
"use strict";
const SCRAPERS = {
  "ameleco": "./ameleco",
  "gescan-division-of-sonepar-canada": "./gescan",
  "gescan": "./gescan",
  "refrigerative-supply-limited-rsl": "./rsl",
  "e-b-horsman-son": "./horsman",
  "eb-horsman-son": "./horsman",
  "guillevin-international": "./guillevin",
  "guillevin": "./guillevin",
  "andrew-sheret-limited": "./sheret",
  "sheret": "./sheret",
  "texcan-a-sonepar-company": "./texcan",
  "texcan": "./texcan"
};
async function main() {
  const which = process.argv[2] || "all";
  const slice = process.argv[3] ? parseInt(process.argv[3], 10) : undefined;
  let ids = which === "all" ? Object.keys(SCRAPERS) : [which];
  if (which === "all") { const seen = new Set(); ids = ids.filter((id) => { const m = SCRAPERS[id]; if (seen.has(m)) return false; seen.add(m); return true; }); }
  for (const id of ids) {
    if (!SCRAPERS[id]) { console.error("unknown scraper: " + id); process.exitCode = 1; continue; }
    console.log("=== " + id + " ===");
    await require(SCRAPERS[id]).run(slice);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
