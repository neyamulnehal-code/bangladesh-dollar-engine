# The Dollar Engine: Bangladesh's reserves under stress

How many months of imports do Bangladesh's reserves cover if garment exports or remittances stall, or fuel prices jump? A Kaggle notebook and an interactive site built from its output. The site is plain HTML, CSS and JavaScript, so it needs no server.

```
docs/       the website (GitHub Pages serves this folder)
notebook/   the Kaggle notebook
```

## What the page does
- A stress lab: sliders for exports, remittances, fuel price and import savings, six presets (including the WTO and UNCTAD estimates of the export loss from LDC graduation), a live gauge and a heat map of every combination. The scenario is saved in the link.
- A peer lab: reserve cover, remittances, inflation, debt service and income per person for Bangladesh and six peers, plus a then-and-now comparison with Sri Lanka and Pakistan at their lowest point.
- A chart of the two dollar engines, a "two truths" section on measurement gaps, and a crisis timeline.

## Data
World Bank World Development Indicators (CC BY 4.0) through the public API, 1990 to the latest year available. The 2026 figures in `site_recent_official.csv` and the timeline come from press reports of Bangladesh Bank, EPB, BBS, IMF and UN releases. They are not from the API, are labelled as such on the page, and should be checked against the originals before you quote them.

## Re-run it
1. Import `notebook/05_dollar_engine.ipynb` on Kaggle and turn Internet ON in Session options.
2. Save Version > Save and Run All. The last cell writes `project5_outputs.zip`.
3. Unzip into `docs/data/` and test locally: `cd docs && python -m http.server 8000`.

## Publish
Settings > Pages > Deploy from a branch > `main` > `/docs`. Add your GitHub and notebook links in `docs/config.js`.

## Limits
- The stress test adds a shock to one year of flows. It ignores financing, policy response and second-round effects.
- WTO (-14.28%) and UNCTAD (-32.24%) are model estimates that differ in method and base year.
- World Bank data is annual and lags; the fuel share is the last one reported (2018) and is applied to today's import bill.
- Bangladesh's export figures have been revised by billions (the EPB correction of US$10.81bn in FY24).
- A correlation of taka depreciation and inflation over 26 years is a hint, not a measure of pass-through.
