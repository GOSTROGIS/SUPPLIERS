/* E.B. Horsman & Son (ebhorsman.com, Magento) — public LIST prices.
   Category pages carry the whole offer inline: 24 products per page,
   each card has the part-number URL, name, image and data-price-amount,
   so no product-page fetches are needed. "Sign in for Best Price" means
   account pricing stays walled — these are the published list prices,
   labelled as such. Resumable by category: state records finished
   category URLs; each run takes the next slice of category pages
   (pagination included), JZ-priority categories first. */
const fs = require("fs");
const path = require("path");
const { fetchText, sleep, writeItems } = require("./lib");

const ID = "e-b-horsman-son";
const BASE = "https://ebhorsman.com";
const STATE = path.join(__dirname, "state", "horsman.json");
const PRIORITY = ["wire", "conduit", "breaker", "loadcentre", "panel", "lighting", "led", "device", "receptacle", "switch", "ev", "charger", "heating", "fuse", "disconnect"];

function loadState() { try { return JSON.parse(fs.readFileSync(STATE, "utf8")); } catch (e) { return { done: [] }; } }
function saveState(s) { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s, null, 1)); }
function priorityOf(u) { const s = u.toLowerCase(); let b = 99; PRIORITY.forEach((k, i) => { if (s.includes(k) && i < b) b = i; }); return b; }

async function categoryUrls(state) {
  if (Array.isArray(state.cats) && state.cats.length) return state.cats;
  const html = await fetchText(BASE + "/products.html");
  const cats = [...new Set([...html.matchAll(/href="(https:\/\/ebhorsman\.com\/products\/[^"]+\.html)"/g)].map((m) => m[1]))];
  cats.sort((a, b) => priorityOf(a) - priorityOf(b));
  state.cats = cats; saveState(state);
  return cats;
}

function parseCards(html, catUrl) {
  const out = [];
  const linkRe = /<a[^>]+class="[^"]*product-item-link[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = linkRe.exec(html))) {
    const url = m[1];
    const partNo = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    /* On this theme the link text is only the part number — the real
       descriptive name is the card's short-description, and the photo
       sits in the anchor BEFORE the name link. Search both sides. */
    const win = html.slice(Math.max(0, m.index - 2600), m.index + 6000);
    const priceM = win.match(/data-price-amount="([\d.]+)"/);
    const imgM = win.match(/<img[^>]+class="[^"]*product-image-photo[^"]*"[^>]*src="([^"]+)"/);
    const descM = html.slice(m.index, m.index + 6000).match(/short-description">([\s\S]*?)<\/div>/);
    const desc = descM ? descM[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
    const sku = url.replace(BASE + "/", "").replace(/\.html$/, "").toUpperCase();
    const cat = catUrl.replace(BASE + "/products/", "").replace(/\.html$/, "").replace(/\//g, " > ");
    out.push({
      sku, name: desc || partNo, brand: desc ? desc.split(" ")[0] : "", unit: "ea",
      price: priceM ? parseFloat(priceM[1]) : null,
      currency: "CAD", moq: null, packQty: null,
      image: imgM && !/placeholder/.test(imgM[1]) ? imgM[1].replace(/&amp;/g, "&").split("?")[0] : null, url, category: cat, stock: ""
    });
  }
  return out;
}

async function run(slice) {
  const maxPages = slice || 60;
  const state = loadState();
  const cats = await categoryUrls(state);
  const done = new Set(state.done || []);
  let items = [];
  try { items = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "items", ID + ".json"), "utf8")).items || []; } catch (e) {}
  const byKey = new Map(items.map((i) => [i.sku + "|" + i.url, i]));
  let pages = 0, added = 0;
  for (const cat of cats) {
    if (pages >= maxPages) break;
    if (done.has(cat)) continue;
    let p = 1, catDone = true;
    while (true) {
      if (pages >= maxPages) { catDone = false; break; }
      const url = p === 1 ? cat : cat + "?p=" + p;
      let html;
      try { html = await fetchText(url); }
      catch (e) { console.log("horsman: skipping " + url + " (" + e.message + ")"); catDone = false; break; }
      pages++;
      const cards = parseCards(html, cat);
      if (!cards.length) break;
      for (const c of cards) { const k = c.sku + "|" + c.url; if (!byKey.has(k)) added++; byKey.set(k, c); }
      await sleep(600);
      if (!new RegExp("[?&]p=" + (p + 1) + "[\"&]").test(html)) break;
      p++;
    }
    if (catDone) { done.add(cat); state.done = [...done]; saveState(state); writeItems(ID, [...byKey.values()]); }
  }
  const all = [...byKey.values()];
  writeItems(ID, all);
  console.log(`horsman: +${added} items (${all.length} total), ${pages} pages this run, ${done.size}/${cats.length} categories done`);
}

if (require.main === module) run(parseInt(process.argv[2] || "60", 10)).catch((e) => { console.error(e); process.exit(1); });
module.exports = { run };
