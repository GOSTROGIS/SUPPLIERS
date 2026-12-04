/* Shared helpers for the SUPPLIERS catalogue scrapers.
   Plain Node (>=18), no dependencies: global fetch + regex/string parsing.
   Every scraper writes data/items/<supplier-id>.json in the feed shape and
   refreshes data/items-index.json. Prices are recorded exactly as
   published; a supplier that does not publish a price yields price: null —
   never an estimate. */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, opts = {}) {
  /* Retry transient answers (406/429/5xx — some storefront WAFs return 406
     intermittently under crawl pacing) and network errors with backoff, so
     one hiccup does not abort a whole slice. */
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await sleep(2000 * Math.pow(2, attempt - 1));
    try {
      const resp = await fetch(url, { headers: { "User-Agent": UA, "Accept": "text/html,application/json,*/*" }, redirect: "follow", ...opts });
      if (resp.ok) return resp.text();
      lastErr = new Error(url + " answered " + resp.status);
      if (![406, 429, 500, 502, 503, 504].includes(resp.status)) throw lastErr;
    } catch (e) {
      lastErr = e;
      if (e && /^https?:.* answered (4\d\d)$/.test(e.message) && ![406, 429].includes(Number(RegExp.$1))) throw e;
    }
  }
  throw lastErr;
}
async function fetchJSON(url, opts = {}) {
  const t = await fetchText(url, opts);
  return JSON.parse(t);
}
function unescapeHtml(s) {
  return String(s || "").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
}
function money(s) {
  if (s == null) return null;
  const m = String(s).replace(/[$,\s]/g, "");
  const n = parseFloat(m);
  return Number.isFinite(n) ? n : null;
}
/* writeItems(supplierId, items) — dedupe by sku (falling back to name+url),
   sort by name, write the items file and the index entry. */
function writeItems(supplierId, items, sourceNote) {
  const seen = new Map();
  for (const it of items) {
    if (!it || !it.name) continue;
    const key = (it.sku || "") + "|" + (it.url || it.name);
    if (!seen.has(key)) seen.set(key, it);
  }
  /* Null moq/packQty keys are omitted (the feed renders absent as n/a, same
     as null) — keeps the big files lean enough to publish via the API. */
  for (const it of seen.values()) {
    if (it.moq == null) delete it.moq;
    if (it.packQty == null) delete it.packQty;
  }
  const list = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  const fetchedAt = new Date().toISOString();
  /* Items files are written compact (no pretty-print) and split into part
     files of at most ~3.6 MB each: they grow to tens of thousands of records
     and every part must stay pushable through the GitHub API (whose ceiling
     sits between 4.2 and 4.9 MB of file content). The index entry carries
     "files" when there is more than one part; the feed loader merges them. */
  const MAX_PART = 3600000;
  const parts = [];
  let cur = [], curLen = 0;
  for (const it of list) {
    const s = JSON.stringify(it).length + 1;
    if (cur.length && curLen + s > MAX_PART) { parts.push(cur); cur = []; curLen = 0; }
    cur.push(it); curLen += s;
  }
  if (cur.length || !parts.length) parts.push(cur);
  const files = [];
  parts.forEach((partItems, i) => {
    const rel = i === 0 ? "data/items/" + supplierId + ".json" : "data/items/" + supplierId + "-" + (i + 1) + ".json";
    const file = { supplier: supplierId, fetchedAt, count: list.length, note: sourceNote || "", part: i + 1, parts: parts.length, items: partItems };
    fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(file));
    files.push(rel);
  });
  for (let i = parts.length + 1; ; i++) {
    const stale = path.join(ROOT, "data/items/" + supplierId + "-" + i + ".json");
    if (!fs.existsSync(stale)) break;
    fs.unlinkSync(stale);
  }
  const idxPath = path.join(ROOT, "data/items-index.json");
  let idx = { generated: "", suppliers: {} };
  try { idx = JSON.parse(fs.readFileSync(idxPath, "utf8")); } catch (_e) {}
  idx.generated = fetchedAt.slice(0, 10);
  idx.suppliers = idx.suppliers || {};
  idx.suppliers[supplierId] = { count: list.length, file: files[0], updated: fetchedAt };
  if (files.length > 1) idx.suppliers[supplierId].files = files;
  fs.writeFileSync(idxPath, JSON.stringify(idx, null, 1));
  console.log(supplierId + ": wrote " + list.length + " items -> " + files.join(", "));
  return list.length;
}
/* loadAllItems(supplierId) — every item currently on disk for a supplier,
   across ALL part files. Scrapers must load through this, never by reading
   data/items/<id>.json alone: once a catalogue splits into parts, reading
   only part 1 and writing back silently destroys the rest. */
function loadAllItems(supplierId) {
  const items = [];
  const seenFiles = new Set();
  const tryFile = (p) => {
    if (seenFiles.has(p) || !fs.existsSync(p)) return;
    seenFiles.add(p);
    try { const d = JSON.parse(fs.readFileSync(p, "utf8")); for (const it of d.items || []) items.push(it); } catch (_e) {}
  };
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "items-index.json"), "utf8"));
    const e = idx.suppliers && idx.suppliers[supplierId];
    if (e && Array.isArray(e.files)) e.files.forEach((f) => tryFile(path.join(ROOT, f)));
  } catch (_e) {}
  tryFile(path.join(ROOT, "data", "items", supplierId + ".json"));
  for (let i = 2; ; i++) {
    const p = path.join(ROOT, "data", "items", supplierId + "-" + i + ".json");
    if (!fs.existsSync(p)) break;
    tryFile(p);
  }
  return items;
}
module.exports = { fetchText, fetchJSON, sleep, unescapeHtml, money, writeItems, loadAllItems, ROOT };
