# Hemp & CBD Merchant Underwriting & FDA Risk Auditor

Automated pure-HTTP **high-risk merchant underwriting & FDA/FTC website risk auditor** built for payment processors/ISOs (NMI, Authorize.net, Bankful, Square Hemp, Shopify risk teams), cannabis insurers, wholesale distributors, and compliance agencies.

Runs in ~1 second per storefront (128–512 MB RAM, zero headless browser) and produces a structured underwriting dossier:
- **Prohibited FDA Disease / Medical Claim Scanner:** Flags cancer, anxiety, depression, PTSD, ADHD, seizures, epilepsy, Alzheimer's, chronic pain, arthritis, and prescription-drug equivalence claims with exact quoted offending excerpts.
- **Restricted & Synthetic Cannabinoid Scanner:** Inspects homepage HTML + Shopify `/products.json` for `Kratom`, `7-OH`, `Amanita Muscaria`, `Tianeptine`, `Delta-8`, `Delta-10`, `HHC`, `THC-P`, `THC-O`, `THC-JD`, and `THCA`.
- **Mandatory Card-Network Policy & Compliance Checklist:** Verifies 21+ age gate, FDA DSHEA disclaimer, 2018 Farm Bill `<0.3% Δ9-THC` disclosure, discoverable COA / Lab Results hub, Refund Policy, Privacy Policy, Terms of Service, physical US address, support contact, and restricted-state shipping disclosures.
- **Deterministic Underwriting Decision:** `APPROVE` | `CONDITIONAL_REVIEW` | `HIGH_RISK_DECLINE` + `underwritingRiskScore` (0–100) + actionable `remediationChecklist[]`.

---

## Pay-Per-Event (PPE) Pricing

| Event | Price (USD) | Charged When |
|---|---|---|
| `apify-actor-start` | `$0.00005` | Once per run |
| `store-underwritten` | `$0.05` | Once per successfully underwritten storefront (`UNDERWRITTEN`). **Never charged** for password-protected, bot-blocked, unreachable, or SSRF-blocked domains. |

---

## Part of the Cannabis & Hemp Compliance Suite
1. **`pestomanifesto/cannabis-hemp-coa-extractor`** — COA PDF → structured cannabinoids, terpenes, safety panels & Farm Bill flags.
2. **`pestomanifesto/cannabis-coa-qr-verifier`** — Verifies COA QR links against 18+ official ISO-17025 lab portals to catch spoofed/tampered PDFs.
3. **`pestomanifesto/hemp-merchant-underwriting-auditor`** *(this Actor)* — Merchant processor & FDA/FTC website risk underwriting.
4. **`pestomanifesto/cannabis-label-packaging-auditor`** — Multi-state packaging, THC serving-cap & child-attractive copycat marketing compliance.

> **Disclaimer:** Automated technical compliance screening utility only — not legal advice or card-network underwriting determination. Always confirm flagged items with human underwriting counsel before approving or declining a merchant account.
