export type StrictnessProfile = 'CARD_NETWORK_STRICT' | 'HEMP_SPECIALTY_ISO';

export type UnderwritingAuditStatus =
    | 'UNDERWRITTEN'
    | 'PASSWORD_PROTECTED'
    | 'BOT_BLOCKED'
    | 'UNREACHABLE'
    | 'SSRF_BLOCKED'
    | 'ERROR';

export type UnderwritingDecision = 'APPROVE' | 'CONDITIONAL_REVIEW' | 'HIGH_RISK_DECLINE';

export type FindingSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface MerchantJobInput {
    domain: string;
    merchantName?: string | null;
    applicationId?: string | null;
    inlineHtml?: string;
    inlineProductsJson?: string;
}

export interface ActorInput {
    domains?: string[];
    merchants?: MerchantJobInput[];
    demoInlineMerchant?: MerchantJobInput;
    strictnessProfile?: StrictnessProfile;
    inspectProductsJson?: boolean;
    requestTimeoutSeconds?: number;
}

export interface DiseaseClaimMatch {
    category: string;
    matchedPhrase: string;
    excerpt: string;
    severity: 'CRITICAL' | 'HIGH';
}

export interface RestrictedSubstanceHit {
    substance:
        | 'DELTA_8_THC'
        | 'DELTA_10_THC'
        | 'HHC'
        | 'THC_P'
        | 'THC_O'
        | 'THC_JD'
        | 'THCA'
        | 'KRATOM'
        | 'SEVEN_OH_MITRAGYNINE'
        | 'AMANITA_MUSCARIA'
        | 'TIANEPTINE';
    label: string;
    tier: 'PROHIBITED_NON_HEMP' | 'SYNTHETIC_INTOXICATING' | 'FARM_BILL_SENSITIVE';
    source: 'storefront_html' | 'products_catalog';
    evidence: string;
}

export interface UnderwritingFinding {
    code:
        | 'FDA_DISEASE_CLAIMS_DETECTED'
        | 'PROHIBITED_NON_HEMP_SUBSTANCE'
        | 'SYNTHETIC_INTOXICATING_CANNABINOID'
        | 'THCA_HIGH_SCRUTINY_PRODUCT'
        | 'MISSING_AGE_GATE_21_PLUS'
        | 'MISSING_FDA_DSHEA_DISCLAIMER'
        | 'MISSING_FARM_BILL_STATEMENT'
        | 'MISSING_COA_LAB_RESULTS_HUB'
        | 'MISSING_REFUND_POLICY'
        | 'MISSING_PRIVACY_POLICY'
        | 'MISSING_TERMS_OF_SERVICE'
        | 'MISSING_SUPPORT_CONTACT'
        | 'MISSING_STATE_SHIPPING_RESTRICTIONS';
    severity: FindingSeverity;
    riskPoints: number;
    title: string;
    evidence: string;
    remediation: string;
}

export interface UnderwritingResult {
    domain: string;
    normalizedUrl: string | null;
    merchantName: string | null;
    applicationId: string | null;
    auditStatus: UnderwritingAuditStatus;
    strictnessProfile: StrictnessProfile;
    underwritingDecision: UnderwritingDecision | null;
    underwritingRiskScore: number;
    fdaDiseaseClaimCount: number;
    restrictedSubstancesSummary: string;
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
    billed: boolean;
    errorCode: string | null;
    errorMessage: string | null;

    fdaDiseaseClaims: DiseaseClaimMatch[];
    restrictedSubstances: RestrictedSubstanceHit[];
    findings: UnderwritingFinding[];
    remediationChecklist: string[];
    qa: {
        verifiedByHuman: false;
        requiresHumanReview: boolean;
        httpStatus: number | null;
        finalUrl: string | null;
        productsInspectedCount: number;
        sourceMode: 'live_http' | 'inline_test';
        elapsedMs: number;
        disclaimer: string;
        processedAt: string;
    };
}
