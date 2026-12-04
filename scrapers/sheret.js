/* Andrew Sheret Limited (sheret.com) — custom storefront.
   The catalogue search the site's own widget uses is a GET returning JSON:
   /account/catalog/product/search (params: query, sortField=sku, sortDir=asc,
   size, page). It needs only a JSESSIONID cookie from any catalogue page —
   no sign-in — and with no category filter it walks the WHOLE catalogue
   (~40k products, totalElements/totalPages in every response). Prices in
   the response (displayPrice) are the anonymous retail prices the site
   itself shows; partId is the manufacturer part number. */
"use strict";
const fs = require("fs");
const path = require("path");
const { sleep, writeItems, loadAllItems, ROOT } = require("./lib");

const ID = "andrew-sheret-limited";
const STATE_PATH = path.join(ROOT, "scrapers", "state", "sheret.json");
const ITEMS_PATH = path.join(ROOT, "data", "items", ID + ".json");
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36" };
const SIZE = 100;

function loadState() { try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch (_e) { return { nextPage: 1, done: false }; } }
function saveState(s) { fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true }); fs.writeFileSync(STATE_PATH, JSON.stringify(s)); }
function loadExisting() { return loadAllItems(ID); }

let cookie = "";
async function get(url, extra) {
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { ...UA, ...(cookie ? { Cookie: cookie } : {}), ...(extra || {}) } });
      if (!r.ok) throw new Error(url + " answered " + r.status);
      return r;
    } catch (e) { last = e; await sleep(2000 * (i + 1)); }
  }
  throw last;
}
async function session() {
  const r = await get("https://www.sheret.com/account/catalog/categories/plumbing");
  await r.text();
  const set = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
}

async function run(slice) {
  const maxPages = slice || 100000;
  const state = loadState();
  if (state.done) { console.log("sheret: catalogue already complete"); return; }
  await session();
  const items = loadExisting();
  let page = state.nextPage || 1;
  let fetched = 0;
  while (fetched < maxPages) {
    const params = new URLSearchParams({ query: "", suggested: "false", sortField: "sku", sortDir: "asc", size: String(SIZE), page: String(page) });
    let d;
    try {
      const r = await get("https://www.sheret.com/account/catalog/product/search?" + params, { "X-Requested-With": "XMLHttpRequest", Referer: "https://www.sheret.com/account/catalog/categories/plumbing" });
      d = await r.json();
    } catch (e) {
      console.log("sheret: page " + page + " failed (" + e.message.slice(0, 60) + ") — refreshing session and stopping; will resume here");
      break;
    }
    const products = (d && d.products) || [];
    if (!products.length) { state.done = true; saveState(state); console.log("sheret: end of catalogue at page " + page); break; }
    for (const p of products) {
      const cats = (p.categories || []).slice().sort((a, b) => (a.level || 0) - (b.level || 0)).map((c) => c.name).filter(Boolean);
      items.push({
        sku: p.sku != null ? String(p.sku) : "", name: p.displayName || p.name || "",
        brand: (p.brand && p.brand.name) || "", unit: "ea",
        price: typeof p.displayPrice === "number" && p.displayPrice > 0 ? p.displayPrice : null, currency: "CAD",
        moq: null, packQty: null, stock: "",
        image: (p.displayImage && (p.displayImage.url || p.displayImage.localPath)) || "",
        url: "https://www.sheret.com/account/catalog/product/" + p.id,
        category: cats.join(" > "), mpn: p.partId || ""
      });
    }
    page++; fetched++;
    state.nextPage = page;
    if (d.totalPages && page > d.totalPages) state.done = true;
    saveState(state);
    if (fetched % 25 === 0) { writeItems(ID, items, "Sheret catalogue search JSON at sheret.com — anonymous retail prices (displayPrice) as the site's own widget receives them. Resumable page crawl."); console.log("sheret: " + fetched + " pages this run, next page " + page + (d.totalElements ? " of ~" + d.totalElements + " products" : "")); }
    if (state.done) { console.log("sheret: catalogue complete"); break; }
    await sleep(250);
  }
  saveState(state);
  writeItems(ID, items, "Sheret catalogue search JSON at sheret.com — anonymous retail prices (displayPrice) as the site's own widget receives them. Resumable page crawl.");
  console.log("sheret slice done: " + fetched + " pages, next page " + state.nextPage + ", done=" + !!state.done);
}
module.exports = { run };
if (require.main === module) run(process.argv[2] ? parseInt(process.argv[2], 10) : undefined).catch((e) => { console.error(e); process.exit(1); });
