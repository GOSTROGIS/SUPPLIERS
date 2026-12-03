/* Refrigerative Supply Limited (rsl.ca) — Shopify.
   Full catalogue through the standard Shopify JSON surface: the sitemap
   index enumerates product handles; /products/<handle>.js returns
   variants with sku, price and images. ~30k products, so the crawl is
   resumable in slices like Gescan's. Prices exactly as published. */
"use strict";
const fs = require("fs");
const path = require("path");
const { fetchText, fetchJSON, sleep, writeItems, ROOT } = require("./lib");

const ID = "refrigerative-supply-limited-rsl";
const STATE_PATH = path.join(ROOT, "scrapers", "state", "rsl.json");
const ITEMS_PATH = path.join(ROOT, "data", "items", ID + ".json");

function loadState() { try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch (_e) { return { done: {} }; } }
function saveState(s) { fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true }); fs.writeFileSync(STATE_PATH, JSON.stringify(s)); }
function loadExisting() { try { return JSON.parse(fs.readFileSync(ITEMS_PATH, "utf8")).items || []; } catch (_e) { return []; } }

async function allHandles() {
  const idx = await fetchText("https://www.rsl.ca/sitemap.xml");
  const shards = [...idx.matchAll(/<loc>([^<]*sitemap_products[^<]*)<\/loc>/g)].map((m) => m[1]);
  const handles = [];
  for (const sh of shards) {
    const xml = await fetchText(sh);
    for (const m of xml.matchAll(/<loc>https:\/\/www\.rsl\.ca\/products\/([^<]+)<\/loc>/g)) handles.push(m[1]);
    await sleep(150);
  }
  return [...new Set(handles)];
}
async function run(slice) {
  const take = slice || 500;
  const state = loadState();
  const handles = await allHandles();
  const todo = handles.filter((h) => !state.done[h]);
  console.log("rsl: " + handles.length + " products, " + todo.length + " remaining, taking " + Math.min(take, todo.length));
  const items = loadExisting();
  let ok = 0;
  for (const h of todo.slice(0, take)) {
    try {
      const p = await fetchJSON("https://www.rsl.ca/products/" + h + ".js");
      for (const v of p.variants || []) {
        items.push({
          sku: v.sku || "", name: (p.title || "") + (v.title && v.title !== "Default Title" ? " — " + v.title : ""),
          brand: p.vendor || "", unit: "ea",
          price: v.price != null ? v.price / 100 : null, currency: "CAD",
          moq: null, packQty: null, stock: v.available ? "in" : "out",
          image: (p.images && p.images[0]) || "", url: "https://www.rsl.ca/products/" + h,
          category: p.type || ""
        });
      }
      ok++;
    } catch (_e) {}
    state.done[h] = 1;
    if (ok % 100 === 0) saveState(state);
    await sleep(250);
  }
  saveState(state);
  writeItems(ID, items, "Shopify JSON at rsl.ca — variant prices as published. Resumable sitemap crawl.");
  console.log("rsl slice done: " + ok + " products, " + (todo.length - Math.min(take, todo.length)) + " remain");
}
if (require.main === module) run(process.argv[2] ? parseInt(process.argv[2], 10) : 500).catch((e) => { console.error(e); process.exit(1); });
module.exports = { run };
