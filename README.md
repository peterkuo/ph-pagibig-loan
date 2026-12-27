# PH Pag-IBIG Loan & MP2

A fast, 100% offline Philippines Pag-IBIG Fund (HDMF) calculator for **Housing Loan amortization by repricing tier** and **MP2 5-year tax-free dividend compounding**.

> **Region Notice (`PH` Only):** Built specifically for Philippines Pag-IBIG Fund 2025–2026 rules. Local planning estimate only — not official financial, tax, or legal advice. Confirm current rates and eligibility with [Pag-IBIG Fund (HDMF)](https://www.pagibigfund.gov.ph/).

## Features

- **Pag-IBIG Housing Loan (End-User Home Financing):**
  - Compare all 8 fixed repricing tiers (`1-Yr 5.75%` to `30-Yr 9.75%` p.a.) side-by-side with 1-tap switching.
  - Integer-centavo amortization with zero payoff rounding drift, remaining balance at end of lock-in period, and estimated 35% Gross Monthly Income (GMI) benchmark.
  - Collapsible advanced options: AHP Socialized (`3.00%`), Expanded 4PH Promo (`4.50%`), Custom rate, estimated MRI + Fire Insurance toggle, and post-repricing rate change simulator.
- **Pag-IBIG MP2 (Modified Pag-IBIG II) 5-Year Savings:**
  - Supports Monthly (`₱500+`), Lump-Sum, or Combined deposits.
  - Models Pag-IBIG annual dividend compounding vs. annual payout using official historical rates (`7.12%` 2025, `7.10%` 2024, `7.05%` 2023, `6.86%` 5-year average, or custom).
  - Shows 100% tax-free dividends and tax saved vs. a 20% bank Final Withholding Tax.
- **Offline & Portable:**
  - Zero external CDN dependencies, zero server uploads, installable PWA (`sw.js`), single-file `offline.html`, CSV export (UTF-8 BOM), and clean A4 print stylesheet.

## License

MIT License — see [LICENSE](./LICENSE).
