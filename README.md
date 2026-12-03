# SUPPLIERS — BC mechanical & electrical supplier directory

The supplier directory for **Landbraid Consulting**, feeding **SlipCurve Estimating**
directly: the Estimating module's Pricing Library has a **Suppliers** tab that reads
`data/suppliers.json` from this repo on every open (via SlipCurve's
`engine/mc-suppliers.js`). Nothing is copied into SlipCurve — correct or extend the
directory here and every SlipCurve install sees it on its next open, with no deploy.

## Files

- `data/suppliers.json` — the canonical feed (43 suppliers, verified 2026-12-03).
- `data/suppliers.csv` — a flat mirror (one row per supplier) for spreadsheet use and
  for SlipCurve's price-book CSV import.

## Record shape

| field | meaning |
| --- | --- |
| `id` | stable slug for the supplier |
| `name` | trading name |
| `trades` | `electrical`, `mechanical`, or both |
| `categories` | what they sell (plumbing, HVAC, wire & cable, …) |
| `divisions` | MasterFormat divisions served (21/22/23/26/27/28/33) |
| `hq` | head office city |
| `locations` | verified BC branch cities (`{city, address?, phone?}`) |
| `phone` | head-office or main BC branch line, as published |
| `website` | company site |
| `notes` | one line of context (ownership, founding, caveats) |
| `source` | where the record was verified |

## Rules for edits

- A supplier belongs here only with a **verified physical presence in BC** and a
  source checked at edit time. Branch lists are the verified subsets — large
  nationals may run additional small counters; add them as they are verified.
- Companies checked and found to have **no** BC presence stay out (Marks Supply,
  Johnstone Supply Canada, Lumen, Franklin Empire, Gerrie Electric, etc. —
  researched 2026-12-03).
- EMCO divisions that trade under their own names and counters (Noble BC,
  Independent Supply, Westlund, Universal Supply) are separate records on purpose:
  an estimator calls the counter, not the parent.

## Catalogue scrapes (prices)

`scrapers/` holds one scraper per supplier whose catalogue is publicly
readable; `data/items/<supplier-id>.json` is what each publishes, and
`data/items-index.json` maps supplier ids to their items files. SlipCurve
Estimating reads the index and the items files live (Force Refresh in the
Suppliers tab re-reads them), landing each product as a `supplierItem`
with sku, name, brand, unit, price, currency, moq, packQty, image, url,
category, stock and fetchedAt.

- `ameleco` — full catalogue from public listings (price + stock). Complete.
- `gescan` — full catalogue with public prices via sitemap + JSON-LD;
  resumable, advances in slices (`scrapers/state/gescan.json`).
- `refrigerative-supply-limited-rsl` — Shopify JSON; resumable slices.

Run locally: `node scrapers/run.js <id|all> [slice]`. In GitHub Actions
("Catalogue scrapes") the same runner advances weekly and on manual
dispatch, committing results back here.

Prices are recorded exactly as published. Suppliers that gate prices
behind trade logins (Nedco, Westburne, Wolseley, Graybar, Guillevin,
EECOL, Texcan, Bartle & Gibson, Master Group, Sinclair, EMCO, Noble BC)
carry catalogue data only where it is public — their price fields stay
null rather than guessed.

Missing-data convention: where a supplier does not publish a value (website, phone, brand, MOQ, pack quantity, stock), the record carries **n/a** — never a blank filled by guessing, and never an estimated price. Prices themselves stay numeric or null in the data so estimate math is never handed text.
