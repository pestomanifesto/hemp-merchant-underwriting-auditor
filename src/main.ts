import { Actor, log } from 'apify';

import { detectStorefrontBlock, normalizeStoreUrl, safeFetchText } from './http.js';
import type {
    ActorInput,
    MerchantJobInput,
    StrictnessProfile,
    UnderwritingAuditStatus,
    UnderwritingResult,
} from './types.js';
import {
    evaluateMerchantUnderwriting,
    stripHtmlToVisibleText,
    UNDERWRITING_DISCLAIMER,
} from './underwritingEngine.js';

const EVENT_STORE_UNDERWRITTEN = 'store-underwritten';
const DEMO_DOMAIN = 'demo-riskyhemp.example.com';

function buildErrorResult(params: {
    job: MerchantJobInput;
    domain: string;
    normalizedUrl: string | null;
    auditStatus: UnderwritingAuditStatus;
    strictnessProfile: StrictnessProfile;
    errorCode: string;
    errorMessage: string;
    httpStatus: number | null;
    finalUrl: string | null;
    sourceMode: 'live_http' | 'inline_test';
    elapsedMs: number;
}): UnderwritingResult {
    return {
        domain: params.domain,
        normalizedUrl: params.normalizedUrl,
        merchantName: params.job.merchantName ?? null,
        applicationId: params.job.applicationId ?? null,
        auditStatus: params.auditStatus,
        strictnessProfile: params.strictnessProfile,
        underwritingDecision: null,
        underwritingRiskScore: 0,
        fdaDiseaseClaimCount: 0,
        restrictedSubstancesSummary: '',
        hasAgeGate: false,
        hasFdaDisclaimer: false,
        hasFarmBillStatement: false,
        hasCoaHub: false,
        manualPdfCoaCount: 0,
        hasRefundPolicy: false,
        hasPrivacyPolicy: false,
        hasTermsOfService: false,
        hasStateShippingDisclosure: false,
        hasPhysicalAddress: false,
        primaryEmail: null,
        primaryPhone: null,
        billed: false,
        errorCode: params.errorCode,
        errorMessage: params.errorMessage,
        fdaDiseaseClaims: [],
        restrictedSubstances: [],
        findings: [],
        remediationChecklist: [],
        qa: {
            verifiedByHuman: false,
            requiresHumanReview: true,
            httpStatus: params.httpStatus,
            finalUrl: params.finalUrl,
            productsInspectedCount: 0,
            sourceMode: params.sourceMode,
            elapsedMs: params.elapsedMs,
            disclaimer: UNDERWRITING_DISCLAIMER,
            processedAt: new Date().toISOString(),
        },
    };
}

export async function underwriteMerchant(
    job: MerchantJobInput,
    options: {
        strictnessProfile: StrictnessProfile;
        inspectProductsJson: boolean;
        timeoutMs: number;
    },
): Promise<UnderwritingResult> {
    const startMs = Date.now();
    const normalized = normalizeStoreUrl(job.domain);

    if (!normalized) {
        return buildErrorResult({
            job,
            domain: job.domain,
            normalizedUrl: null,
            auditStatus: 'ERROR',
            strictnessProfile: options.strictnessProfile,
            errorCode: 'INVALID_DOMAIN',
            errorMessage: `Invalid domain/URL: "${job.domain}"`,
            httpStatus: null,
            finalUrl: null,
            sourceMode: job.inlineHtml ? 'inline_test' : 'live_http',
            elapsedMs: Date.now() - startMs,
        });
    }

    const { url: baseUrl, domain } = normalized;
    const isInline = typeof job.inlineHtml === 'string' && job.inlineHtml.length > 0;
    const sourceMode: 'live_http' | 'inline_test' = isInline ? 'inline_test' : 'live_http';

    let html = '';
    let httpStatus: number | null = 200;
    let finalUrl = baseUrl;

    if (isInline) {
        html = job.inlineHtml ?? '';
        const block = detectStorefrontBlock(html, 200, baseUrl);
        if (block) {
            return buildErrorResult({
                job,
                domain,
                normalizedUrl: baseUrl,
                auditStatus: block,
                strictnessProfile: options.strictnessProfile,
                errorCode: block,
                errorMessage: `Storefront detected as ${block}`,
                httpStatus: 200,
                finalUrl: baseUrl,
                sourceMode,
                elapsedMs: Date.now() - startMs,
            });
        }
    } else {
        const res = await safeFetchText(baseUrl, options.timeoutMs);
        httpStatus = res.status;
        finalUrl = res.finalUrl;
        if (!res.ok) {
            const status: UnderwritingAuditStatus =
                res.blockedReason === 'PASSWORD_PROTECTED'
                    ? 'PASSWORD_PROTECTED'
                    : res.blockedReason === 'BOT_BLOCKED'
                        ? 'BOT_BLOCKED'
                        : res.errorCode?.startsWith('SSRF_')
                            ? 'SSRF_BLOCKED'
                            : 'UNREACHABLE';
            return buildErrorResult({
                job,
                domain,
                normalizedUrl: baseUrl,
                auditStatus: status,
                strictnessProfile: options.strictnessProfile,
                errorCode: res.errorCode ?? status,
                errorMessage: res.errorMessage ?? `Failed to fetch ${baseUrl}`,
                httpStatus,
                finalUrl,
                sourceMode,
                elapsedMs: Date.now() - startMs,
            });
        }
        html = res.body;
    }

    let productsJsonText = job.inlineProductsJson ?? '';
    if (!isInline && options.inspectProductsJson && !productsJsonText) {
        const origin = (() => {
            try {
                return new URL(finalUrl).origin;
            } catch {
                return baseUrl;
            }
        })();
        const prodRes = await safeFetchText(
            `${origin}/products.json?limit=250`,
            Math.min(options.timeoutMs, 15000),
            'application/json,text/plain;q=0.8,*/*;q=0.5',
        );
        if (prodRes.ok && prodRes.body.trim().startsWith('{')) {
            productsJsonText = prodRes.body;
        }
    }

    const visibleText = stripHtmlToVisibleText(html);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const inferredName =
        job.merchantName?.trim()
        || (titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().split(/[|–—:-]/)[0]?.trim() : null)
        || domain;

    const evaluation = evaluateMerchantUnderwriting({
        html,
        visibleText,
        productsJsonText,
        strictnessProfile: options.strictnessProfile,
    });

    return {
        domain,
        normalizedUrl: baseUrl,
        merchantName: inferredName,
        applicationId: job.applicationId ?? null,
        auditStatus: 'UNDERWRITTEN',
        strictnessProfile: options.strictnessProfile,
        underwritingDecision: evaluation.decision,
        underwritingRiskScore: evaluation.riskScore,
        fdaDiseaseClaimCount: evaluation.fdaDiseaseClaims.length,
        restrictedSubstancesSummary: evaluation.restrictedSubstances.map((s) => s.label).join(', '),
        hasAgeGate: evaluation.flags.hasAgeGate,
        hasFdaDisclaimer: evaluation.flags.hasFdaDisclaimer,
        hasFarmBillStatement: evaluation.flags.hasFarmBillStatement,
        hasCoaHub: evaluation.flags.hasCoaHub,
        manualPdfCoaCount: evaluation.flags.manualPdfCoaCount,
        hasRefundPolicy: evaluation.flags.hasRefundPolicy,
        hasPrivacyPolicy: evaluation.flags.hasPrivacyPolicy,
        hasTermsOfService: evaluation.flags.hasTermsOfService,
        hasStateShippingDisclosure: evaluation.flags.hasStateShippingDisclosure,
        hasPhysicalAddress: evaluation.flags.hasPhysicalAddress,
        primaryEmail: evaluation.flags.primaryEmail,
        primaryPhone: evaluation.flags.primaryPhone,
        billed: false,
        errorCode: null,
        errorMessage: null,
        fdaDiseaseClaims: evaluation.fdaDiseaseClaims,
        restrictedSubstances: evaluation.restrictedSubstances,
        findings: evaluation.findings,
        remediationChecklist: evaluation.remediationChecklist,
        qa: {
            verifiedByHuman: false,
            requiresHumanReview: evaluation.decision !== 'APPROVE',
            httpStatus,
            finalUrl,
            productsInspectedCount: evaluation.productsInspectedCount,
            sourceMode,
            elapsedMs: Date.now() - startMs,
            disclaimer: UNDERWRITING_DISCLAIMER,
            processedAt: new Date().toISOString(),
        },
    };
}

export function resolveMerchantJobs(input: ActorInput): MerchantJobInput[] {
    const jobs: MerchantJobInput[] = [];
    if (Array.isArray(input.domains)) {
        for (const d of input.domains) {
            if (typeof d === 'string' && d.trim()) jobs.push({ domain: d.trim() });
        }
    }
    if (Array.isArray(input.merchants)) {
        for (const m of input.merchants) {
            if (m && typeof m.domain === 'string' && m.domain.trim()) jobs.push(m);
        }
    }
    if (jobs.length === 0 && input.demoInlineMerchant?.domain?.trim()) {
        jobs.push(input.demoInlineMerchant);
    }

    const seen = new Set<string>();
    const out: MerchantJobInput[] = [];
    for (const j of jobs) {
        const key = j.domain.trim().toLowerCase();
        if (jobs.length > 1 && key === DEMO_DOMAIN) continue;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(j);
    }
    return out;
}

async function main(): Promise<void> {
    await Actor.init();
    const input = (await Actor.getInput<ActorInput>()) ?? {};
    const jobs = resolveMerchantJobs(input);

    const strictnessProfile: StrictnessProfile = input.strictnessProfile ?? 'CARD_NETWORK_STRICT';
    const inspectProductsJson = input.inspectProductsJson !== false;
    const timeoutMs = Math.max(5, Math.min(60, input.requestTimeoutSeconds ?? 20)) * 1000;

    const summary = {
        totalJobs: jobs.length,
        underwritten: 0,
        approved: 0,
        conditionalReview: 0,
        highRiskDecline: 0,
        billed: 0,
        errorsByCategory: {} as Record<string, number>,
        stoppedEarlyOnChargeLimit: false,
    };

    for (const job of jobs) {
        const result = await underwriteMerchant(job, {
            strictnessProfile,
            inspectProductsJson,
            timeoutMs,
        });

        if (result.auditStatus === 'UNDERWRITTEN') {
            summary.underwritten += 1;
            if (result.underwritingDecision === 'APPROVE') summary.approved += 1;
            else if (result.underwritingDecision === 'CONDITIONAL_REVIEW') summary.conditionalReview += 1;
            else summary.highRiskDecline += 1;

            try {
                const charge = await Actor.charge({ eventName: EVENT_STORE_UNDERWRITTEN, count: 1 });
                result.billed = true;
                summary.billed += 1;
                await Actor.pushData(result);
                if (charge?.eventChargeLimitReached) {
                    summary.stoppedEarlyOnChargeLimit = true;
                    break;
                }
            } catch (err) {
                log.warning(`PPE charge skipped/local: ${err instanceof Error ? err.message : String(err)}`);
                await Actor.pushData(result);
            }
        } else {
            const cat = result.errorCode ?? result.auditStatus;
            summary.errorsByCategory[cat] = (summary.errorsByCategory[cat] ?? 0) + 1;
            await Actor.pushData(result);
        }
    }

    await Actor.setValue('UNDERWRITING_SUMMARY', summary);
    log.info('Hemp merchant underwriting batch complete', summary);
    await Actor.exit();
}

const isDirectEntry =
    typeof process !== 'undefined'
    && process.argv[1]
    && (process.argv[1].endsWith('/main.js') || process.argv[1].endsWith('/main.ts'));

if (isDirectEntry) {
    main().catch(async (err) => {
        log.exception(err instanceof Error ? err : new Error(String(err)), 'Fatal Actor error');
        await Actor.exit({ exitCode: 1 });
    });
}
