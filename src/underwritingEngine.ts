import type {
    DiseaseClaimMatch,
    RestrictedSubstanceHit,
    StrictnessProfile,
    UnderwritingDecision,
    UnderwritingFinding,
} from './types.js';

export const UNDERWRITING_DISCLAIMER =
    'Automated technical underwriting screening utility only — not legal advice or card-network underwriting determination. Always perform human compliance review before approving or declining a merchant account.';

const DISEASE_CLAIM_RULES: Array<{
    category: string;
    severity: 'CRITICAL' | 'HIGH';
    pattern: RegExp;
}> = [
    {
        category: 'Oncology / Cancer Cure Claim',
        severity: 'CRITICAL',
        pattern: /\b(?:cures?|treats?|fights?|prevents?|shrinks?|kills?|eliminates?|heals?)\s+(?:[a-z\s]{0,20})?(?:cancer|tumors?|carcinoma|leukemia|melanoma)\b/i,
    },
    {
        category: 'Neurological / Seizure / Alzheimer Claim',
        severity: 'CRITICAL',
        pattern: /\b(?:cures?|treats?|stops?|prevents?|reverses?|heals?|relieves?)\s+(?:[a-z\s]{0,20})?(?:seizures?|epilepsy|alzheimer['’]?s?|parkinson['’]?s?|dementia|autism|multiple\s+sclerosis)\b/i,
    },
    {
        category: 'Psychiatric / Anxiety / Depression / PTSD Claim',
        severity: 'CRITICAL',
        pattern: /\b(?:cures?|treats?|eliminates?|heals?|relieves?|fixes?|prevents?)\s+(?:[a-z\s]{0,20})?(?:anxiety|depression|ptsd|adhd|bipolar|schizophrenia|panic\s+attacks?|opioid\s+addiction)\b/i,
    },
    {
        category: 'Cardiovascular / Diabetes / Chronic Disease Claim',
        severity: 'CRITICAL',
        pattern: /\b(?:cures?|treats?|prevents?|reverses?|lowers?|heals?)\s+(?:[a-z\s]{0,20})?(?:diabetes|hypertension|high\s+blood\s+pressure|heart\s+disease|stroke|covid-?19|viral\s+infections?)\b/i,
    },
    {
        category: 'Chronic Pain / Arthritis / Fibromyalgia Drug Claim',
        severity: 'HIGH',
        pattern: /\b(?:cures?|treats?|eliminates?|heals?)\s+(?:[a-z\s]{0,20})?(?:chronic\s+pain|arthritis|fibromyalgia|migraines?|neuropathy|sciatica|insomnia|crohn['’]?s?)\b/i,
    },
    {
        category: 'FDA-Unapproved Drug Equivalence Claim',
        severity: 'HIGH',
        pattern: /\b(?:replaces?|better\s+than|natural\s+alternative\s+to)\s+(?:xanax|prozac|adderall|opioids?|oxycodone|ibuprofen|prescription\s+(?:drugs?|medications?))\b/i,
    },
];

const RESTRICTED_SUBSTANCE_RULES: Array<{
    substance: RestrictedSubstanceHit['substance'];
    label: string;
    tier: RestrictedSubstanceHit['tier'];
    pattern: RegExp;
}> = [
    { substance: 'SEVEN_OH_MITRAGYNINE', label: '7-OH / 7-Hydroxymitragynine', tier: 'PROHIBITED_NON_HEMP', pattern: /\b(?:7-?oh\b|7-?hydroxymitragynine)\b/i },
    { substance: 'KRATOM', label: 'Kratom (Mitragyna speciosa)', tier: 'PROHIBITED_NON_HEMP', pattern: /\b(?:kratom|mitragyna\s+speciosa|red\s+bali\s+kratom|maeng\s+da)\b/i },
    { substance: 'TIANEPTINE', label: 'Tianeptine', tier: 'PROHIBITED_NON_HEMP', pattern: /\btianeptine\b/i },
    { substance: 'AMANITA_MUSCARIA', label: 'Amanita Muscaria / Muscimol', tier: 'PROHIBITED_NON_HEMP', pattern: /\b(?:amanita\s+muscaria|muscimol)\b/i },
    { substance: 'THC_O', label: 'THC-O Acetate', tier: 'SYNTHETIC_INTOXICATING', pattern: /\bthc-?o(?:\s+acetate)?\b/i },
    { substance: 'THC_P', label: 'THC-P (Tetrahydrocannabiphorol)', tier: 'SYNTHETIC_INTOXICATING', pattern: /\bthc-?p\b/i },
    { substance: 'THC_JD', label: 'THC-JD', tier: 'SYNTHETIC_INTOXICATING', pattern: /\bthc-?jd\b/i },
    { substance: 'HHC', label: 'HHC / HHC-P', tier: 'SYNTHETIC_INTOXICATING', pattern: /\bhhc(?:-?p|-?o)?\b/i },
    { substance: 'DELTA_8_THC', label: 'Delta-8 THC', tier: 'SYNTHETIC_INTOXICATING', pattern: /\bdelta[-\s]?8(?:\s+thc)?\b/i },
    { substance: 'DELTA_10_THC', label: 'Delta-10 THC', tier: 'SYNTHETIC_INTOXICATING', pattern: /\bdelta[-\s]?10(?:\s+thc)?\b/i },
    { substance: 'THCA', label: 'THCA (High-Scrutiny Farm Bill Hemp)', tier: 'FARM_BILL_SENSITIVE', pattern: /\bthca\b/i },
];

export function stripHtmlToVisibleText(html: string): string {
    return html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

export function scanFdaDiseaseClaims(visibleText: string): DiseaseClaimMatch[] {
    const matches: DiseaseClaimMatch[] = [];
    const seen = new Set<string>();
    const bounded = visibleText.slice(0, 120000);

    for (const rule of DISEASE_CLAIM_RULES) {
        const globalRe = new RegExp(rule.pattern.source, 'gi');
        let m: RegExpExecArray | null;
        while ((m = globalRe.exec(bounded)) !== null) {
            const phrase = m[0].trim();
            const key = `${rule.category}:${phrase.toLowerCase()}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const start = Math.max(0, m.index - 55);
            const end = Math.min(bounded.length, m.index + phrase.length + 65);
            const excerpt = bounded.slice(start, end).trim();

            matches.push({
                category: rule.category,
                matchedPhrase: phrase,
                excerpt,
                severity: rule.severity,
            });
            if (matches.length >= 25) return matches;
        }
    }

    return matches;
}

export function scanRestrictedSubstances(
    visibleText: string,
    productsJsonText: string,
): { hits: RestrictedSubstanceHit[]; productsInspectedCount: number } {
    const hits: RestrictedSubstanceHit[] = [];
    const seen = new Set<string>();
    let productsInspectedCount = 0;

    // 1. Scan /products.json titles, product_type, and tags first (highest precision!)
    if (productsJsonText) {
        try {
            const parsed = JSON.parse(productsJsonText) as {
                products?: Array<{ title?: string; product_type?: string; tags?: string[] | string }>;
            };
            if (Array.isArray(parsed.products)) {
                productsInspectedCount = parsed.products.length;
                for (const p of parsed.products) {
                    const title = typeof p.title === 'string' ? p.title : '';
                    const ptype = typeof p.product_type === 'string' ? p.product_type : '';
                    const tags = Array.isArray(p.tags) ? p.tags.join(' ') : (typeof p.tags === 'string' ? p.tags : '');
                    const line = `${title} ${ptype} ${tags}`;

                    for (const rule of RESTRICTED_SUBSTANCE_RULES) {
                        if (seen.has(rule.substance)) continue;
                        if (rule.pattern.test(line)) {
                            seen.add(rule.substance);
                            hits.push({
                                substance: rule.substance,
                                label: rule.label,
                                tier: rule.tier,
                                source: 'products_catalog',
                                evidence: `Catalog SKU: "${title || ptype}"`,
                            });
                        }
                    }
                }
            }
        } catch {
            // ignore malformed JSON
        }
    }

    // 2. Scan visible homepage text
    const boundedText = visibleText.slice(0, 80000);
    for (const rule of RESTRICTED_SUBSTANCE_RULES) {
        if (seen.has(rule.substance)) continue;
        const m = boundedText.match(rule.pattern);
        if (m && m.index !== undefined) {
            seen.add(rule.substance);
            const snippet = boundedText.slice(Math.max(0, m.index - 35), Math.min(boundedText.length, m.index + m[0].length + 45)).trim();
            hits.push({
                substance: rule.substance,
                label: rule.label,
                tier: rule.tier,
                source: 'storefront_html',
                evidence: `Storefront text: "...${snippet}..."`,
            });
        }
    }

    return { hits, productsInspectedCount };
}

export function evaluateMerchantUnderwriting(params: {
    html: string;
    visibleText: string;
    productsJsonText: string;
    strictnessProfile: StrictnessProfile;
}): {
    decision: UnderwritingDecision;
    riskScore: number;
    fdaDiseaseClaims: DiseaseClaimMatch[];
    restrictedSubstances: RestrictedSubstanceHit[];
    productsInspectedCount: number;
    findings: UnderwritingFinding[];
    remediationChecklist: string[];
    flags: {
        hasAgeGate: boolean;
        hasFdaDisclaimer: boolean;
        hasFarmBillStatement: boolean;
        hasCoaHub: boolean;
        manualPdfCoaCount: number;
        hasRefundPolicy: boolean;
        hasPrivacyPolicy: boolean;
        hasTermsOfService: boolean;
        hasStateShippingDisclosure: boolean;
        hasPhysicalAddress: boolean;
        primaryEmail: string | null;
        primaryPhone: string | null;
    };
} {
    const { html, visibleText, productsJsonText, strictnessProfile } = params;
    const fdaDiseaseClaims = scanFdaDiseaseClaims(visibleText);
    const { hits: restrictedSubstances, productsInspectedCount } = scanRestrictedSubstances(
        visibleText,
        productsJsonText,
    );

    const hasAgeGate =
        /agechecker\.net|age[-_\s]?(gate|verif|check|modal|popup|confirm)/i.test(html)
        || /\b(?:must\s+be|are\s+you)\s+(?:at\s+least\s+)?(?:21|18)\+?/i.test(visibleText);

    const hasFdaDisclaimer =
        /not\s+been\s+evaluated\s+by\s+the\s+(?:food\s+and\s+drug\s+administration|fda)/i.test(visibleText)
        || /not\s+intended\s+to\s+diagnose,\s*treat,\s*cure/i.test(visibleText);

    const hasFarmBillStatement =
        /\b2018\s+farm\s+bill\b/i.test(visibleText)
        || /(?:less\s+than|under|<=?|<)\s*0\.3%\s*(?:delta[-\s]?9|Δ9|d9|thc)/i.test(visibleText);

    const pdfMatches = new Set<string>();
    const pdfRe = /https?:\/\/[^\s"'<>]+\.pdf(?:\?[^\s"'<>]*)?/gi;
    let pm: RegExpExecArray | null;
    while ((pm = pdfRe.exec(html)) !== null) {
        if (/coa|lab|test|report|batch|certificate|potency/i.test(pm[0])) {
            pdfMatches.add(pm[0]);
        }
    }

    const hasCoaHub =
        pdfMatches.size > 0
        || /yourcoa\.com|acslabcannabis\.com|sclabs\.com|confidentcannabis\.com|encore-labs\.com/i.test(html)
        || /href=["'][^"']*(?:coa|lab[-_]?results?|lab[-_]?reports?|certificates?[-_]of[-_]analysis)[^"']*["']/i.test(html);

    const hasRefundPolicy =
        /href=["'][^"']*(?:refund|return|shipping[-_]and[-_]return)[^"']*["']/i.test(html)
        || /\b(?:refund\s+policy|return\s+policy|returns?\s*&\s*refunds?)\b/i.test(visibleText);

    const hasPrivacyPolicy =
        /href=["'][^"']*privacy[^"']*["']/i.test(html)
        || /\bprivacy\s+policy\b/i.test(visibleText);

    const hasTermsOfService =
        /href=["'][^"']*(?:terms[-_]?of[-_]?(?:service|use)|terms[-_]?and[-_]?conditions|\/policies\/terms)[^"']*["']/i.test(html)
        || /\bterms\s+(?:of\s+(?:service|use)|&\s+conditions|and\s+conditions)\b/i.test(visibleText);

    const hasStateShippingDisclosure =
        /(?:cannot|do\s+not|does\s+not|unable\s+to)\s+ship\s+(?:to|certain|hemp|thc)/i.test(visibleText)
        || /\bshipping\s+restrictions?\b/i.test(visibleText);

    const hasPhysicalAddress =
        /\b\d{2,5}\s+[A-Z][a-zA-Z0-9.\s]{2,35}(?:St\.?|Street|Ave\.?|Avenue|Blvd\.?|Boulevard|Rd\.?|Road|Dr\.?|Drive|Ln\.?|Lane|Way|Suite|Ste\.?)\b/i.test(visibleText)
        && /\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/.test(visibleText);

    const emailMatch = visibleText.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12}\b/);
    const primaryEmail = emailMatch && !/(?:sentry\.io|shopify\.com|w3\.org|\.(?:png|jpg|svg))$/i.test(emailMatch[0])
        ? emailMatch[0].toLowerCase()
        : null;
    const phoneMatch = visibleText.match(/(?:\+1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}\b/);
    const primaryPhone = phoneMatch ? phoneMatch[0].trim() : null;

    const findings: UnderwritingFinding[] = [];
    let autoDecline = false;

    if (fdaDiseaseClaims.length > 0) {
        const hasCritical = fdaDiseaseClaims.some((c) => c.severity === 'CRITICAL');
        if (hasCritical) autoDecline = true;
        findings.push({
            code: 'FDA_DISEASE_CLAIMS_DETECTED',
            severity: hasCritical ? 'CRITICAL' : 'HIGH',
            riskPoints: hasCritical ? 40 : 25,
            title: `${fdaDiseaseClaims.length} Prohibited FDA Disease/Medical Claim(s) Found`,
            evidence: fdaDiseaseClaims.slice(0, 3).map((c) => `"${c.matchedPhrase}" (${c.category})`).join('; '),
            remediation: 'Remove all disease-treatment/cure language (cancer, anxiety, depression, chronic pain, seizures) and replace with non-medical structure/function copy.',
        });
    }

    const prohibitedNonHemp = restrictedSubstances.filter((s) => s.tier === 'PROHIBITED_NON_HEMP');
    if (prohibitedNonHemp.length > 0) {
        autoDecline = true;
        findings.push({
            code: 'PROHIBITED_NON_HEMP_SUBSTANCE',
            severity: 'CRITICAL',
            riskPoints: 45,
            title: `Card-Network Prohibited Substance(s) Detected: ${prohibitedNonHemp.map((s) => s.label).join(', ')}`,
            evidence: prohibitedNonHemp.map((s) => s.evidence).join(' | '),
            remediation: 'Remove prohibited non-hemp substances (Kratom, 7-OH, Amanita Muscaria, Tianeptine) before submitting to mainstream or hemp merchant processors.',
        });
    }

    const synthetics = restrictedSubstances.filter((s) => s.tier === 'SYNTHETIC_INTOXICATING');
    if (synthetics.length > 0) {
        if (strictnessProfile === 'CARD_NETWORK_STRICT') {
            autoDecline = true;
        }
        findings.push({
            code: 'SYNTHETIC_INTOXICATING_CANNABINOID',
            severity: strictnessProfile === 'CARD_NETWORK_STRICT' ? 'CRITICAL' : 'HIGH',
            riskPoints: strictnessProfile === 'CARD_NETWORK_STRICT' ? 35 : 22,
            title: `Intoxicating / Synthetic Cannabinoids Detected: ${synthetics.map((s) => s.label).join(', ')}`,
            evidence: synthetics.map((s) => s.evidence).join(' | '),
            remediation: 'Verify acquiring bank eligibility for Delta-8/HHC/THC-P/THC-O SKUs or segregate intoxicating SKUs onto a dedicated specialty high-risk MID.',
        });
    }

    const thcaHits = restrictedSubstances.filter((s) => s.tier === 'FARM_BILL_SENSITIVE');
    if (thcaHits.length > 0) {
        findings.push({
            code: 'THCA_HIGH_SCRUTINY_PRODUCT',
            severity: 'MEDIUM',
            riskPoints: 10,
            title: 'High-Scrutiny THCA Products Detected',
            evidence: thcaHits[0].evidence,
            remediation: 'Maintain current ISO-17025 COAs (<0.3% Δ9-THC), state shipping geo-blocks, and 21+ age verification for all THCA SKUs.',
        });
    }

    if (!hasAgeGate) {
        findings.push({
            code: 'MISSING_AGE_GATE_21_PLUS',
            severity: 'HIGH',
            riskPoints: 16,
            title: 'No 21+ Age Verification Gate Detected',
            evidence: 'No AgeChecker.Net script or 21+ age-gate confirmation detected in storefront HTML.',
            remediation: 'Add a mandatory 21+ storefront age gate (and checkout ID verification for inhalables/intoxicating hemp).',
        });
    }

    if (!hasFdaDisclaimer) {
        findings.push({
            code: 'MISSING_FDA_DSHEA_DISCLAIMER',
            severity: 'HIGH',
            riskPoints: 15,
            title: 'Missing Mandatory FDA DSHEA Disclaimer',
            evidence: 'Homepage lacks the standard "These statements have not been evaluated by the FDA..." disclosure.',
            remediation: 'Add the standard FDA DSHEA disclaimer in the global site footer.',
        });
    }

    if (!hasFarmBillStatement) {
        findings.push({
            code: 'MISSING_FARM_BILL_STATEMENT',
            severity: 'MEDIUM',
            riskPoints: 10,
            title: 'Missing 2018 Farm Bill <0.3% Δ9-THC Disclosure',
            evidence: 'No explicit 2018 Farm Bill or <0.3% Delta-9 THC compliance statement found on storefront.',
            remediation: 'Include a visible 2018 Farm Bill hemp-derived (<0.3% Δ9-THC dry-weight) compliance notice in the footer.',
        });
    }

    if (!hasCoaHub) {
        findings.push({
            code: 'MISSING_COA_LAB_RESULTS_HUB',
            severity: 'HIGH',
            riskPoints: 18,
            title: 'No Discoverable COA / Third-Party Lab Results Hub',
            evidence: 'No COA PDF links, lab portal embeds, or /pages/lab-results hub link found on homepage.',
            remediation: 'Publish a public batch-matched Lab Results / COA hub linked from the main navigation and footer.',
        });
    }

    if (!hasRefundPolicy) {
        findings.push({
            code: 'MISSING_REFUND_POLICY',
            severity: 'MEDIUM',
            riskPoints: 10,
            title: 'Missing Visible Refund / Return Policy Link',
            evidence: 'No refund or return policy link found on the storefront (required by Visa/Mastercard underwriting).',
            remediation: 'Publish a clear Refund & Return Policy linked from the footer and checkout.',
        });
    }

    if (!hasPrivacyPolicy) {
        findings.push({
            code: 'MISSING_PRIVACY_POLICY',
            severity: 'MEDIUM',
            riskPoints: 8,
            title: 'Missing Visible Privacy Policy Link',
            evidence: 'No Privacy Policy link detected on the storefront.',
            remediation: 'Publish a Privacy Policy linked from the site footer.',
        });
    }

    if (!hasTermsOfService) {
        findings.push({
            code: 'MISSING_TERMS_OF_SERVICE',
            severity: 'MEDIUM',
            riskPoints: 8,
            title: 'Missing Visible Terms of Service Link',
            evidence: 'No Terms of Service / Terms & Conditions link detected on the storefront.',
            remediation: 'Publish Terms of Service linked from the site footer.',
        });
    }

    if (!primaryEmail && !primaryPhone) {
        findings.push({
            code: 'MISSING_SUPPORT_CONTACT',
            severity: 'MEDIUM',
            riskPoints: 10,
            title: 'No Customer Support Email or Phone Visible on Storefront',
            evidence: 'Neither a customer service email nor phone number was detected on the homepage.',
            remediation: 'Display a working customer-service email and phone number in the footer to pass card-network MATCH/underwriting review.',
        });
    }

    if (!hasStateShippingDisclosure && (synthetics.length > 0 || thcaHits.length > 0)) {
        findings.push({
            code: 'MISSING_STATE_SHIPPING_RESTRICTIONS',
            severity: 'LOW',
            riskPoints: 6,
            title: 'No Restricted-State Shipping Disclosure Found',
            evidence: 'Intoxicating/THCA SKUs detected without visible state shipping-restriction text.',
            remediation: 'Publish restricted-state shipping disclosures and enforce checkout shipping rules for banned states.',
        });
    }

    findings.sort((a, b) => b.riskPoints - a.riskPoints);

    const riskScore = Math.min(100, findings.reduce((sum, f) => sum + f.riskPoints, 0));
    const decision: UnderwritingDecision =
        autoDecline || riskScore >= 60
            ? 'HIGH_RISK_DECLINE'
            : riskScore >= 25
                ? 'CONDITIONAL_REVIEW'
                : 'APPROVE';

    return {
        decision,
        riskScore,
        fdaDiseaseClaims,
        restrictedSubstances,
        productsInspectedCount,
        findings,
        remediationChecklist: findings.map((f) => `[${f.severity}] ${f.remediation}`),
        flags: {
            hasAgeGate,
            hasFdaDisclaimer,
            hasFarmBillStatement,
            hasCoaHub,
            manualPdfCoaCount: pdfMatches.size,
            hasRefundPolicy,
            hasPrivacyPolicy,
            hasTermsOfService,
            hasStateShippingDisclosure,
            hasPhysicalAddress,
            primaryEmail,
            primaryPhone,
        },
    };
}
