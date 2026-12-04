# SUPPLIERS — BC mechanical & electrical supplier directory

The supplier directory for **Landbraid Consulting**, feeding **SlipCurve Estimating**
directly: the Estimating module's Pricing Library has a **Suppliers** tab that reads
`data/suppliers.json` from this repo on every open (via SlipCurve's
`engine/mc-suppliers.js`). Nothing is copied into SlipCurve — correct or extend the
directory here and every SlipCurve install sees it on its next open, with no deploy.

## Files

- `data/suppliers.json` — the canonical feed (52 suppliers, verified 2026-12-03).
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

## Expansion sweep (2026-12-03, second pass)

Nine more suppliers verified against their own sites/locators and added: Kasa Supply, Gregg Distributors, Motion Canada, Grainger Canada, Viking SupplyNet, Spartan Controls, Wajax, Commercial Lighting Products, Convoy Supply. Of these, only Grainger Canada publishes prices anonymously (bot-protected site; a feed would be browser-harvested). Checked and rejected this pass: Würth Canada (sales reps only, no BC location), Desco, United Refrigeration Canada (Ontario only), Titan Enersave, CD/M2 Lightworks, PS Refrigeration (not wholesalers). Still unverified and NOT in the directory: White Cap Canada, Fastenal Canada, Flocor, Applied Industrial Technologies, E.H. Price (own locators could not be read; BC presence indicated but unconfirmed).
