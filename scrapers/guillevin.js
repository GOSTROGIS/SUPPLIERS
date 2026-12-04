/* Guillevin International (guillevin.com) — Shopify, prices account-gated.
   Two phases, because Shopify caps /products.json pagination at page 100
   (page 101 answers HTTP 400):
   Phase A — /products.json pages 1..100 (250/page, ~25k products).
   Phase B — the sitemap's product handles, fetched one by one via
   /products/<handle>.js (the RSL pattern), skipping handles already
   covered by Phase A items. Prices are zeroed for anonymous visitors in
   both surfaces, so price is recorded null — never the fake 0.00.
   SKUs, vendors, images and availability are public. Resumable: state
   holds the phase, the next JSON page and the done-handle marks. */
"use strict";
const fs = require("fs");
const path = require("path");
const { fetchText, fetchJSON, sleep, writeItems, loadAllItems, ROOT } = require("./lib");

const ID = "guillevin-international";
const STATE_PATH = path.join(ROOT, "scrapers", "state", "guillevin.json");
const NOTE = "Shopify at guillevin.com — prices are account-gated (zeroed anonymously), recorded null. Phase A products.json (pages 1-100, Shopify's cap), phase B sitemap handles via .js.";

function loadState() { try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch (_e) { return { phase: "A", nextPage: 1, done: {} }; } }
function saveState(s) { fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true }); fs.writeFileSync(STATE_PATH, JSON.stringify(s)); }
function loadExisting() { return loadAllItems(ID); }

function pushVariants(items, p) {
  for (const v of p.variants || []) {
    const price = v.price != null ? parseFloat(v.price) : null;
    items.push({
      sku: v.sku || "", name: (p.title || "") + (v.title && v.title !== "Default Title" ? " — " + v.title : ""),
      brand: p.vendor || "", unit: "ea",
      price: price && price > 0 ? price : null, currency: "CAD",
      moq: null, packQty: null, stock: v.available ? "in" : "out",
      image: (p.images && p.images[0] && (typeof p.images[0] === "string" ? p.images[0] : p.images[0].src)) || "",
      url: "https://www.guillevin.com/products/" + p.handle,
      category: p.product_type || ""
    });
  }
}

async function allHandles() {
  const idx = await fetchText("https://www.guillevin.com/sitemap.xml");
  const shards = [...idx.matchAll(/<loc>([^<]*sitemap_products[^<]*)<\/loc>/g)].map((m) => m[1]);
  const handles = [];
  for (const sh of shards) {
    const xml = await fetchText(sh);
    for (const m of xml.matchAll(/<loc>https:\/\/www\.guillevin\.com\/products\/([^<]+)<\/loc>/g)) handles.push(m[1]);
    await sleep(150);
  }
  return [...new Set(handles)];
}

async function run(slice) {
  const state = loadState();
  state.done = state.done || {};
  const items = loadExisting();

  if (state.phase === "A") {
    let page = state.nextPage || 1;
    let fetched = 0;
    const maxPages = slice || 100;
    while (page <= 100 && fetched < maxPages) {
      let data;
      try { data = await fetchJSON("https://www.guillevin.com/products.json?limit=250&page=" + page); }
      catch (e) { console.log("guillevin A: page " + page + " failed (" + e.message.slice(0, 60) + ") — stopping, will resume here"); saveState(state); writeItems(ID, items, NOTE); return; }
      const products = (data && data.products) || [];
      if (!products.length) { state.phase = "B"; break; }
      for (const p of products) pushVariants(items, p);
      page++; fetched++;
      state.nextPage = page;
      if (page > 100) state.phase = "B";
      saveState(state);
      if (fetched % 25 === 0) writeItems(ID, items, NOTE);
      await sleep(500);
    }
    if (state.phase !== "B" && page <= 100) { saveState(state); writeItems(ID, items, NOTE); console.log("guillevin A slice done: next page " + page); return; }
    state.phase = "B";
    saveState(state);
    writeItems(ID, items, NOTE);
    console.log("guillevin: phase A complete (" + items.length + " items), moving to phase B");
  }

  /* Phase B — sitemap handles not already covered. */
  const covered = new Set(items.map((i) => i.url));
  const handles = await allHandles();
  const todo = handles.filter((h) => !state.done[h] && !covered.has("https://www.guillevin.com/products/" + h));
  console.log("guillevin B: " + handles.length + " handles, " + todo.length + " remaining, taking " + Math.min(slice || 2000, todo.length));
  const take = slice || 2000;
  let ok = 0;
  for (const h of todo.slice(0, take)) {
    try { const p = await fetchJSON("https://www.guillevin.com/products/" + h + ".js"); pushVariants(items, p); ok++; }
    catch (_e) {}
    state.done[h] = 1;
    if (ok % 200 === 0 && ok > 0) { saveState(state); writeItems(ID, items, NOTE); }
    await sleep(250);
  }
  state.doneAll = todo.length <= take;
  saveState(state);
  writeItems(ID, items, NOTE);
  console.log("guillevin B slice done: " + ok + " products, " + (todo.length - Math.min(take, todo.length)) + " handles remain");
}
module.exports = { run };
if (require.main === module) run(process.argv[2] ? parseInt(process.argv[2], 10) : undefined).catch((e) => { console.error(e); process.exit(1); });
