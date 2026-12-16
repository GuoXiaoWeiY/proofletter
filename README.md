# IncomeProof

Free browser-based PDF tools for rent receipts, payment receipts, payslips, and document formatting. No sign-up is required. Form entries and PDF generation stay in your browser.

**Website:** [incomeproof.co](https://incomeproof.co/)

## Create a PDF

| Tool | What it does |
|---|---|
| [Rent receipt generator](https://incomeproof.co/rent-receipt/) | Record a real rent payment and download a receipt. |
| [Payment receipt generator](https://incomeproof.co/payment-receipt/) | Record a real payment, including amount, date, and method. |
| [Payslip generator](https://incomeproof.co/payslip/) | Itemize earnings and deductions for a pay period. |
| [Document formatter](https://incomeproof.co/document-formatter/) | Format a letter or document with headings, dates, contact details, and sign-off. |

The tools are free to use without an account. PDFs include a small “Generated with IncomeProof” footer. Output is formatted for A4 and prints on US Letter when set to fit the page.

## Employment and income letter guides

IncomeProof also explains how employer-issued verification works. The guides cover [proof of employment letters](https://incomeproof.co/what-is-proof-of-employment-letter), [requesting an employment verification letter](https://incomeproof.co/how-to-write-employment-verification-letter), [salary verification letters](https://incomeproof.co/salary-verification-letter), [self-employment records](https://incomeproof.co/self-employed-employment-verification-letter), and [rental applications](https://incomeproof.co/employment-verification-letter-for-apartment).

**The tools do not create or verify employment or income proof letters.** An employer verification must be issued and signed by an authorized employer representative. Receipts should only record transactions that actually occurred.

## How it works

The site is built with static HTML, CSS, and JavaScript. Client-side PDF generation uses the bundled jsPDF library at `assets/jspdf.umd.min.js`. There is no framework, bundler, or build step.

To run the site locally from the repository root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`.

## Analytics and deployment

The site uses Cloudflare Web Analytics and GA4 (`G-CKLQTPQ3ZK`). PDF downloads emit a `download_click` event with the tool name. Do not add personal form values to analytics events.

The site is hosted on Cloudflare Pages in project `incomeproof`. Deployments are manual, so pushing to `main` does not publish website code. To deploy the site files with Wrangler:

```sh
wrangler pages deploy . --project-name incomeproof --branch main
```

Verify the live site after every production deployment.
