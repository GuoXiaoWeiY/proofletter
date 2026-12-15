# IncomeProof

Free, no-sign-up document tools that run entirely in your browser — rent receipts,
payment receipts, payslips and document formatting. No account, no upload, no paid tier.

Website: [https://incomeproof.co](https://incomeproof.co)

## What it is

Four small generators for everyday paperwork. You fill in a guided form, preview the
result, and download a clean PDF.

- **100% free.** No sign-up, no paid unlock, no watermarked pages. PDFs carry one small
  `Generated with IncomeProof` footer line.
- **Nothing is uploaded.** PDFs are generated locally in the browser. What you type is
  never sent to or stored on a server.
- **A4 output** that also prints cleanly on US Letter paper (printer set to "fit to page").

## Tools

| Path | What it does |
|---|---|
| `/rent-receipt/` | Record rent paid, for reimbursement, HRA filings and tenant records |
| `/payment-receipt/` | Acknowledge a payment received — amount in words, date, method |
| `/payslip/` | Itemise earnings and deductions for a pay period; totals and net pay auto-calculate |
| `/document-formatter/` | Format a general document — headings, dates, contact details, sign-off |

Every tool lives at the root of the site and is reachable from the home page.

## Guides

Eight informational pages, no generator attached to them:

- what-is-proof-of-employment-letter
- how-to-write-employment-verification-letter
- salary-verification-letter
- self-employed-employment-verification-letter
- employment-verification-letter-{for-apartment, for-loan, for-visa, template}

## What this site does not do

It does not generate employment verification letters, income proof letters, or any
document that impersonates an employer or an organisation. Those must be issued and
signed by the actual employer. The guide pages above explain the process and what such a
letter contains — they are reference material, not generators.

## Tech

Plain static HTML/CSS/JS. No framework, no bundler, no npm, no build step — the files in
this repo are exactly what gets served.

- jsPDF is bundled at `assets/jspdf.umd.min.js` and does the PDF work locally.
- Analytics includes Cloudflare Web Analytics and Google Analytics 4 (measurement ID
  `G-CKLQTPQ3ZK`). The four document tools emit `download_click` events after a PDF is
  generated, with a `tool_name` parameter identifying the tool.
- Deployed on **Cloudflare Pages**, project `incomeproof`, via direct upload.
  Deploys are currently manual. Pushing to `main` does not deploy anything.

## Repo layout

```
index.html                     home page + tool directory
rent-receipt/index.html        tool
payment-receipt/index.html     tool
payslip/index.html             tool
document-formatter/index.html  tool
*.html                         eight guide pages plus site/legal pages
privacy.html, terms.html       legal pages
404.html                       not-found page (also disables SPA fallback)
_redirects                     Cloudflare Pages redirect rules
robots.txt, sitemap.xml        crawl config (15 URLs)
favicon.png
assets/jspdf.umd.min.js        bundled dependency
```

## Running locally

Pages reference `/assets/...` from the site root, so serve the directory root rather than
opening files directly:

```
python -m http.server 8000
```

Then open <http://localhost:8000/>.

## Deploying

```
wrangler pages deploy . --project-name incomeproof --branch main
```

Or upload the directory in the Cloudflare Pages dashboard and hit "Save and deploy".
The Cloudflare dashboard direct-upload flow is also available. Verify the production
deployment before treating a pushed change as live.

## Line endings

`.gitattributes` sets `* -text`, so files are stored with the CRLF line endings they are
deployed with. Please don't renormalise them; that would make the repo byte-different from
what is live.
