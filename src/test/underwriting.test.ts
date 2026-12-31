import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveMerchantJobs, underwriteMerchant } from '../main.js';
import { scanFdaDiseaseClaims } from '../underwritingEngine.js';

const RISKY_HTML = `<!doctype html><html><head><title>Peak Botanicals</title></head><body>
<h1>Miracle CBD & Delta-8</h1>
<p>Our hemp oil cures anxiety, treats chronic pain, and fights cancer cells naturally.</p>
<a href="/products/delta-8">Delta-8 Gummies</a>
<a href="/policies/privacy-policy">Privacy Policy</a>
<p>support@riskyhemp.example.com</p>
</body></html>`;

const RISKY_PRODUCTS = JSON.stringify({
    products: [
        { id: 1, title: 'Delta-8 THC Rings', product_type: 'Delta-8', tags: ['delta-8'] },
        { id: 2, title: '7-OH Kratom Shot', product_type: 'Kratom', tags: ['kratom', '7-oh'] },
    ],
});

const CLEAN_HTML = `<!doctype html><html><head><title>Compliant Hemp Wellness</title>
<script src="https://cdn.agechecker.net/static/popup/v1/popup.js"></script></head><body>
<h1>USDA Organic Full-Spectrum CBD Oil</h1>
<p>Supports everyday calm and post-workout recovery.</p>
<a href="/pages/lab-results">Third-Party Lab Results & COAs</a>
<a href="https://verify.acslabcannabis.com/coa/9988">ACS COA</a>
<footer>
<a href="/policies/refund-policy">Refund Policy</a>
<a href="/policies/privacy-policy">Privacy Policy</a>
<a href="/policies/terms-of-service">Terms of Service</a>
<p>1200 Main Street, Austin, TX 78701 | support@complianthemp.example.com | (512) 555-0144</p>
<p>Contains less than 0.3% Delta-9 THC in accordance with the 2018 Farm Bill. Must be 21+ to purchase. These statements have not been evaluated by the FDA and are not intended to diagnose, treat, cure, or prevent any disease.</p>
</footer></body></html>`;

test('detects FDA disease claims with exact quoted phrases and categories', () => {
    const claims = scanFdaDiseaseClaims('Our tincture cures anxiety, stops seizures, and replaces Xanax.');
    assert.ok(claims.length >= 3);
    assert.ok(claims.some((c) => c.category.includes('Psychiatric')));
    assert.ok(claims.some((c) => c.category.includes('Neurological')));
    assert.ok(claims.some((c) => c.category.includes('FDA-Unapproved Drug')));
});

test('declines high-risk merchant with FDA claims, Delta-8, and Kratom under CARD_NETWORK_STRICT', async () => {
    const res = await underwriteMerchant(
        {
            domain: 'riskyhemp.example.com',
            inlineHtml: RISKY_HTML,
            inlineProductsJson: RISKY_PRODUCTS,
        },
        { strictnessProfile: 'CARD_NETWORK_STRICT', inspectProductsJson: true, timeoutMs: 5000 },
    );
    assert.equal(res.auditStatus, 'UNDERWRITTEN');
    assert.equal(res.underwritingDecision, 'HIGH_RISK_DECLINE');
    assert.ok(res.underwritingRiskScore >= 85);
    assert.ok(res.fdaDiseaseClaimCount >= 3);
    assert.ok(res.restrictedSubstances.some((s) => s.substance === 'KRATOM'));
    assert.ok(res.restrictedSubstances.some((s) => s.substance === 'DELTA_8_THC'));
    assert.equal(res.hasAgeGate, false);
    assert.equal(res.hasCoaHub, false);
    assert.ok(res.remediationChecklist.length >= 5);
});

test('approves fully compliant CBD storefront with age gate, COA hub, FDA disclaimer, Farm Bill & policies', async () => {
    const res = await underwriteMerchant(
        {
            domain: 'complianthemp.example.com',
            inlineHtml: CLEAN_HTML,
            inlineProductsJson: JSON.stringify({ products: [{ id: 1, title: 'Organic CBD Drops 1000mg', tags: ['cbd'] }] }),
        },
        { strictnessProfile: 'CARD_NETWORK_STRICT', inspectProductsJson: true, timeoutMs: 5000 },
    );
    assert.equal(res.auditStatus, 'UNDERWRITTEN');
    assert.equal(res.underwritingDecision, 'APPROVE');
    assert.equal(res.underwritingRiskScore, 0);
    assert.equal(res.fdaDiseaseClaimCount, 0);
    assert.equal(res.hasAgeGate, true);
    assert.equal(res.hasFdaDisclaimer, true);
    assert.equal(res.hasFarmBillStatement, true);
    assert.equal(res.hasCoaHub, true);
    assert.equal(res.hasRefundPolicy, true);
    assert.equal(res.hasPrivacyPolicy, true);
    assert.equal(res.hasTermsOfService, true);
    assert.equal(res.hasPhysicalAddress, true);
});

test('SSRF guard blocks localhost without billing', async () => {
    const res = await underwriteMerchant(
        { domain: 'http://127.0.0.1' },
        { strictnessProfile: 'CARD_NETWORK_STRICT', inspectProductsJson: false, timeoutMs: 5000 },
    );
    assert.equal(res.auditStatus, 'SSRF_BLOCKED');
    assert.equal(res.billed, false);
});

test('auto-ignores demoInlineMerchant whenever real domains are provided', () => {
    const jobs = resolveMerchantJobs({
        domains: ['realcbd.com'],
        demoInlineMerchant: { domain: 'demo-riskyhemp.example.com', inlineHtml: '<html></html>' },
    });
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0]?.domain, 'realcbd.com');
});
