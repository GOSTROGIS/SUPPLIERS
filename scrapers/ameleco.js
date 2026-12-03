/* AMELECO (shop.ameleco.com) — JZ Electric's supplier.
   The catalogue listings are server-rendered and public: each page holds
   40 product cards with SKU, name, category, stock flag, price (CAD) and a
   deterministic image URL. No login, no sitemap; paginate /en/products
   until a page returns no cards. Prices and stock exactly as published. */
"use strict";
const { fetchText, sleep, unescapeHtml, money, writeItems } = require("./lib");

const BASE = "https://shop.ameleco.com";
const ID = "ameleco";

function parseCards(html) {
  const out = [];
  const arts = html.match(/<article[\s\S]*?<\/article>/g) || [];
  for (const a of arts) {
    const href = (a.match(/href="(\/en\/products\/\d+)"/) || [])[1];
    const img = (a.match(/<img[^>]+src="([^"]+)"/) || [])[1];
    const sku = (a.match(/tracking-\[0\.04em\][^>]*>([^<]+)</) || [])[1];
    const name = (a.match(/<h2[^>]*><a[^>]*>([\s\S]*?)<\/a>/) || [])[1];
    const cat = (a.match(/<p class="line-clamp-2[^>]*>([\s\S]*?)<\/p>/) || [])[1];
    const price = (a.match(/<span class="price[^>]*>([^<]+)<\/span>/) || [])[1];
    const stock = /IN STOCK/.test(a) ? "in" : (/OUT OF STOCK/.test(a) ? "out" : "");
    if (!href || !name) continue;
    out.push({
      sku: unescapeHtml(sku || ""),
      name: unescapeHtml(name.replace(/<[^>]+>/g, "")),
      brand: "",
      unit: "ea",
      price: money(price),
      currency: "CAD",
      moq: null,
      packQty: null,
      stock,
      image: img ? (img.startsWith("http") ? img : BASE + img) : "",
      url: BASE + href,
      category: unescapeHtml(cat || "")
    });
  }
  return out;
}

async function run(limitPages) {
  const items = [];
  for (let page = 1; page <= (limitPages || 500); page++) {
    const html = await fetchText(BASE + "/en/products?page=" + page);
    const cards = parseCards(html);
    if (!cards.length) { console.log("page " + page + ": no cards — end of catalogue"); break; }
    items.push(...cards);
    console.log("page " + page + ": " + cards.length + " cards (total " + items.length + ")");
    await sleep(300);
  }
  return writeItems(ID, items, "Public listings at shop.ameleco.com/en/products — price and stock as published, no login.");
}
if (require.main === module) run(process.argv[2] ? parseInt(process.argv[2], 10) : 0).catch((e) => { console.error(e); process.exit(1); });
module.exports = { run };
