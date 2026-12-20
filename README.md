# IncomeProof

Free browser-based PDF tools for rent receipts, payment receipts, payslips, and document formatting. No sign-up is required. Form entries and PDF generation stay in your browser.

**Website:** [incomeproof.co](https://incomeproof.co/?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_home)

## Draft a message

Choose a starting point, replace the bracketed prompts, then use **Copy message** to paste the text into your email.

- [Ask HR for an employment letter](https://incomeproof.co/document-formatter/?template=hr-request&utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_hr_request) — explain why you need the letter.
- [Request an employer letter for a visa](https://incomeproof.co/document-formatter/?template=visa-request&utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_visa_request) — add the destination and the instructions from your checklist.
- [Write a self-employment statement](https://incomeproof.co/document-formatter/?template=self-employment-statement&utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_self_employment_statement) — specify the period, income measure and supporting records. Check that the recipient accepts a personal statement.

## Create a PDF

| Tool | What it does |
|---|---|
| [Rent receipt generator](https://incomeproof.co/rent-receipt/?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_rent_receipt) | Record rent received. Reuse tenant and property details for the next receipt in the same tab. |
| [Payment receipt generator](https://incomeproof.co/payment-receipt/?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_payment_receipt) | Record a payment received. Start the next installment with the same payer and payee details. |
| [Payslip generator](https://incomeproof.co/payslip/?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_payslip) | Itemize earnings and deductions for a pay period. |
| [Document formatter](https://incomeproof.co/document-formatter/?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_blank_document) | Format a letter or document with headings, dates, contact details, and sign-off. |

The tools are free to use without an account. PDFs include a small “Generated with IncomeProof” footer. Output is formatted for A4 and prints on US Letter when set to fit the page.

## Employment and income letter guides

IncomeProof also explains how employer-issued verification works. The guides cover [proof of employment letters](https://incomeproof.co/what-is-proof-of-employment-letter?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_employment_guide), [requesting an employment verification letter](https://incomeproof.co/how-to-write-employment-verification-letter?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_writing_guide), [salary verification letters](https://incomeproof.co/salary-verification-letter?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_salary_guide), [self-employment records](https://incomeproof.co/self-employed-employment-verification-letter?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_self_employment_guide), and [rental applications](https://incomeproof.co/employment-verification-letter-for-apartment?utm_source=github&utm_medium=referral&utm_campaign=readme&utm_content=repository_readme_rental_guide).

**The tools do not create or verify employment or income proof letters.** An employer verification must be issued and signed by an authorized employer representative. Receipts should only record transactions that actually occurred.

## How it works

The site is built with static HTML, CSS, and JavaScript. Client-side PDF generation uses the bundled jsPDF library at `assets/jspdf.umd.min.js`. There is no framework, bundler, or build step.

To run the site locally from the repository root:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/`.

## Analytics and deployment

For GitHub traffic, filter by session source / medium `github / referral` and campaign `readme`. Use Session manual ad content to compare individual links. Earlier links shared the value `repository_readme`. Direct template links leave the internal guide source unset.

For the document formatter, compare sessions with tool_open, tool_edit_start, and download_click in that order, grouped by Guide source when available. tool_edit_start is sent at most once per page load on the first user edit outside example mode. Prefilling a template does not count. Use download_validation_failed to investigate blocked attempts separately, since a session can contain several attempts and still complete a download.

All four PDF tools emit `download_validation_failed` when validation blocks a non-example PDF download attempt. The event includes the tool name and an approved guide source when known. Count these events as attempts. A single session can include multiple attempts.

### December 17, 2026 release comparison

Compare December 10–16 with December 18–24 once both reports cover the full windows. Omit the release day. In Search Console, use Web Search and record clicks, impressions, CTR, and average position for the whole domain and separately for the homepage, salary guide, and writing guide. Record each guide’s latest crawl and index status separately. In GA4, compare Organic Search sessions and engaged sessions by landing page. Check sessions with tool opens, first edits and completed copies or downloads. Count each user once across `message_copy` and `download_click`. Track `receipt_restart` separately as same-tab reuse. Keep example downloads and validation attempts separate. Record the report cutoff and avoid drawing conclusions from a single click or session.

The site uses Cloudflare Web Analytics and GA4 (`G-CKLQTPQ3ZK`). Tool page loads emit `tool_open` with the tool name. An approved same-site guide path is recorded as `source_page` when available. A PDF save call that returns without throwing emits `download_click` with the tool name and approved guide source when available. After Fill example, saves emit `example_download` until the form is cleared, even if example values were edited. Neither download event proves the file was retained. Do not add personal form values or full referrer URLs to analytics events.

Run the offline download tracking checks with `node --test tests/download-tracking.test.cjs`. These checks send no analytics events.

The site is hosted on Cloudflare Pages in project `incomeproof`. Deployments are manual, so pushing to `main` does not publish website code. To deploy the site files with Wrangler:

```sh
pwsh -File ./deploy.ps1
```

Verify the live site after every production deployment.

Successful copies of completed document bodies emit message_copy for regular documents and example_message_copy after Fill example. Example copies stay separate from regular copy conversions. Both events include only the tool and approved guide source, never the copied text.
