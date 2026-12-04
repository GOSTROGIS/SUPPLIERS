/* Texcan (texcan.com, Sonepar) — wire & cable catalogue, NO public prices.
   Same Sonepar build as Gescan: the sitemap index lists product sitemaps
   (3,718 product URLs at build time) and every product page carries a
   JSON-LD Product block with name, brand, sku, mpn and image — but
   offers.price is empty (Texcan publishes no prices), so price is null.
   The LD availability is a store-less default (OutOfStock everywhere), so
   stock is left blank rather than publishing a wrong value.
   Resumable like Gescan: state holds done marks only. Delay 1.1s. */
"use strict";
const fs = require("fs");
const path = require("path");
const { fetchText, sleep, unescapeHtml, writeItems, loadAllItems, ROOT } = require("./lib");

const ID = "texcan-a-sonepar-company";
const STATE_PATH = path.join(ROOT, "scrapers", "state", "texcan.json");
const ITEMS_PATH = path.join(ROOT, "data", "items", ID + ".json");
const DELAY_MS = 1100;

function loadState() { try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch (_e) { return { done: {} }; } }
function saveState(s) { fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true }); fs.writeFileSync(STATE_PATH, JSON.stringify(s)); }
function loadExisting() { return loadAllItems(ID); }

async function allProductUrls() {
  const idx = await fetchText("https://www.texcan.com/sitemaps/sitemap.xml");
  const shards = [...idx.matchAll(/<loc>([^<]*productssitemap[^<]*)<\/loc>/g)].map((m) => m[1]);
  const urls = [];
  for (const sh of shards) {
    const xml = await fetchText(sh);
    for (const m of xml.matchAll(/<loc>([^<]*)<\/loc>/g)) urls.push(m[1]);
    await sleep(200);
  }
  return [...new Set(urls)];
}
function parseProduct(html, url) {
  const m = html.match(/<script type="application\/ld(?:\+|&#x2B;)json">([\s\S]*?)<\/script>/);
  if (!m) return null;
  let j; try { j = JSON.parse(m[1]); } catch (_e) { return null; }
  if (!j || j["@type"] !== "Product" || !j.name) return null;
  const offers = j.offers || {};
  const price = offers.price != null && offers.price !== "" ? parseFloat(offers.price) : null;
  const catParts = url.split("/products/")[1].split("/").slice(0, -1).map((s) => s.replace(/^\d+-/, "").replace(/-/g, " "));
  return {
    sku: unescapeHtml(j.sku || ""), name: unescapeHtml(j.name),
    brand: unescapeHtml((j.brand && j.brand.name) || ""), unit: "ea",
    price: Number.isFinite(price) ? price : null, currency: offers.priceCurrency || "CAD",
    moq: null, packQty: null, stock: "",
    image: typeof j.image === "string" ? j.image : "", url,
    category: catParts.join(" > "), mpn: unescapeHtml(j.mpn || "")
  };
}
async function run(slice) {
  const take = slice || 500;
  const state = loadState();
  const urls = await allProductUrls();
  const todo = urls.filter((u) => !state.done[u]);
  console.log("texcan: " + urls.length + " product URLs, " + todo.length + " remaining, taking " + Math.min(take, todo.length));
  const items = loadExisting();
  let ok = 0, failed = 0;
  for (const u of todo.slice(0, take)) {
    try {
      const html = await fetchText(u);
      const it = parseProduct(html, u);
      if (it) { items.push(it); ok++; } else failed++;
    } catch (_e) { failed++; }
    state.done[u] = 1;
    if ((ok + failed) % 50 === 0) { saveState(state); writeItems(ID, items, "Sonepar JSON-LD at texcan.com — no prices published (offers.price empty), recorded null. Resumable sitemap crawl."); }
    await sleep(DELAY_MS);
  }
  saveState(state);
  writeItems(ID, items, "Sonepar JSON-LD at texcan.com — no prices published (offers.price empty), recorded null. Resumable sitemap crawl.");
  console.log("texcan slice done: " + ok + " parsed, " + failed + " failed/unparsed, " + (todo.length - Math.min(take, todo.length)) + " remain");
}
module.exports = { run };
if (require.main === module) run(process.argv[2] ? parseInt(process.argv[2], 10) : undefined).catch((e) => { console.error(e); process.exit(1); });
