/* Gescan (gescan.com, Sonepar) — full catalogue WITH public prices.
   Enumeration: the sitemap index lists per-category product sitemaps
   (~50 product URLs each). Every product page carries a JSON-LD Product
   block (the script type is HTML-escaped as application/ld&#x2B;json) with
   name, brand, sku, image and offers.price in CAD, exactly as published.
   The crawl is resumable: scrapers/state/gescan.json records processed
   URLs, each run takes the next slice, and results accumulate into
   data/items/<directory-id>.json — so scheduled runs walk the whole catalogue
   without re-fetching. Delay between pages: 1.1s. */
"use strict";
const fs = require("fs");
const path = require("path");
const { fetchText, sleep, unescapeHtml, writeItems, ROOT } = require("./lib");

const ID = "gescan-division-of-sonepar-canada";
const STATE_PATH = path.join(ROOT, "scrapers", "state", "gescan.json");
const ITEMS_PATH = path.join(ROOT, "data", "items", ID + ".json");
const DELAY_MS = 1100;

function loadState() {
  try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch (_e) { return { done: {} }; }
}
function saveState(s) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(s));
}
function loadExisting() {
  try { return JSON.parse(fs.readFileSync(ITEMS_PATH, "utf8")).items || []; } catch (_e) { return []; }
}
/* JZ Electric's work first: panel/service gear, wire, conduit, devices,
   lighting, EV and heat-pump electrical — those shards crawl before
   plumbing-adjacent and specialty categories. */
const PRIORITY = ["loadcentre", "breaker", "panel", "conduit", "wire", "cable", "raceway", "receptacle", "switch", "lighting", "lamp", "ev-", "charger", "disconnect", "fuse", "heating", "device", "box"];
function priorityOf(url) {
  const u = url.toLowerCase();
  let best = 99;
  PRIORITY.forEach((k, i) => { if (u.includes(k) && i < best) best = i; });
  return best;
}
async function allProductUrls(state) {
  /* The URL list is deliberately NOT cached in the state file: 69,643
     URLs made it 14 MB — unpushable through the API and pure bloat in
     the repo. Enumeration costs a few minutes per run; state stays
     small (done marks only) and publishable. */
  const idx = await fetchText("https://www.gescan.com/sitemaps/sitemap.xml");
  const shards = [...idx.matchAll(/<loc>([^<]*productssitemap[^<]*)<\/loc>/g)].map((m) => m[1]);
  const urls = [];
  for (const sh of shards) {
    const xml = await fetchText(sh);
    for (const m of xml.matchAll(/<loc>([^<]*)<\/loc>/g)) urls.push(m[1]);
    await sleep(200);
  }
  const deduped = [...new Set(urls)];
  deduped.sort((a, b) => priorityOf(a) - priorityOf(b));
  return deduped;
}
function parseProduct(html, url) {
  const m = html.match(/<script type="application\/ld&#x2B;json">([\s\S]*?)<\/script>/);
  if (!m) return null;
  let j; try { j = JSON.parse(m[1]); } catch (_e) { return null; }
  if (!j || j["@type"] !== "Product" || !j.name) return null;
  const offers = j.offers || {};
  const price = offers.price != null ? parseFloat(offers.price) : null;
  const uom = (html.match(/Price[^<]*<\/[^>]+>[\s\S]{0,200}?\/(EA|M|FT|KG|PR|SET|BOX|L)\b/) || [])[1];
  const catParts = url.split("/products/")[1].split("/").slice(0, -1).map((s) => s.replace(/^\d+-/, "").replace(/-/g, " "));
  return {
    sku: unescapeHtml(j.sku || j.mpn || ""),
    name: unescapeHtml(j.name),
    brand: unescapeHtml((j.brand && j.brand.name) || ""),
    unit: uom ? uom.toLowerCase() : "ea",
    price: Number.isFinite(price) ? price : null,
    currency: offers.priceCurrency || "CAD",
    moq: null,
    packQty: null,
    stock: /InStock/.test(String(offers.availability || "")) ? "in" : "",
    image: typeof j.image === "string" ? j.image : "",
    url,
    category: catParts.join(" > ")
  };
}
async function run(slice) {
  const take = slice || 300;
  const state = loadState();
  const urls = await allProductUrls(state);
  const todo = urls.filter((u) => !state.done[u]);
  console.log("gescan: " + urls.length + " product URLs, " + todo.length + " remaining, taking " + Math.min(take, todo.length));
  const items = loadExisting();
  let ok = 0, failed = 0;
  for (const url of todo.slice(0, take)) {
    try {
      const html = await fetchText(url);
      const it = parseProduct(html, url);
      if (it) { items.push(it); ok++; } else failed++;
    } catch (_e) { failed++; }
    state.done[url] = 1;
    if ((ok + failed) % 50 === 0) { saveState(state); writeItems(ID, items, "Public product pages at gescan.com — JSON-LD price as published (account pricing differs). Resumable sitemap crawl."); console.log("  …" + (ok + failed) + " processed, " + ok + " items"); }
    await sleep(DELAY_MS);
  }
  saveState(state);
  writeItems(ID, items, "Public product pages at gescan.com — JSON-LD price as published (account pricing differs). Resumable sitemap crawl.");
  console.log("gescan slice done: +" + ok + " items, " + failed + " unparsed/failed, " + (todo.length - Math.min(take, todo.length)) + " URLs remain");
}
if (require.main === module) run(process.argv[2] ? parseInt(process.argv[2], 10) : 300).catch((e) => { console.error(e); process.exit(1); });
module.exports = { run };
