// TypeScript interfaces for UK Legal Will & Testament Generator
// Based on england-wales-will-wizard.md specification

export interface WillInstructionSet {
    jurisdiction: "england_wales";
    meta: Meta;
    eligibility: Eligibility;
    complexityTriage: ComplexityTriage;
    testator: Testator;
    executors: Executor[];
    guardians: GuardianSection;
    gifts: GiftSection;
    residue: ResidueSection;
    funeral: FuneralSection;
    capacityCheck: CapacityCheck;
    executionPlan: ExecutionPlan;
    acknowledgements: Acknowledgements;
}

export interface Meta {
    version: string;
    createdAt: string;        // ISO date-time
    updatedAt?: string;
}

// Hard legal gate
export interface Eligibility {
    over18: boolean;              // must be true
    actsVoluntarily: boolean;     // must be true
    understandsWillConcept: boolean; // must be true
    jurisdictionConfirmed: boolean;  // "I am making this will under the law of England & Wales"
}

// Triage for complexity -> refer out
export interface ComplexityTriage {
    foreignRealEstate: boolean;
    multipleJurisdictions: boolean;
    businessInterests: boolean;
    trustsRequired: boolean;
    disabledOrVulnerableBeneficiaries: boolean;
    disputedFamilySituation: boolean;
    wantsTaxPlanningAdvice: boolean;
}

export interface Testator {
    fullName: string;
    previousNames?: string[];
    dateOfBirth?: string;
    addressLine1: string;
    addressLine2?: string;
    townCity: string;
    county?: string;
    postcode: string;
    maritalStatus:
    | "single"
    | "married"
    | "civil_partnership"
    | "divorced"
    | "widowed"
    | "separated"
    | "cohabiting";
    hasChildrenUnder18: boolean;
}

export interface Executor {
    fullName: string;
    relationship?: string;
    addressLine1: string;
    addressLine2?: string;
    townCity: string;
    county?: string;
    postcode: string;
    isProfessionalExecutor: boolean;
    ageKnownOver18: boolean;        // should be true
    isReserveExecutor: boolean;
}

export interface GuardianSection {
    applicable: boolean;            // usually if hasChildrenUnder18
    guardians: Guardian[];
    notesForGuardians?: string;
}

export interface Guardian {
    fullName: string;
    relationship?: string;
    addressLine1: string;
    addressLine2?: string;
    townCity: string;
    county?: string;
    postcode: string;
}

export interface GiftSection {
    specificGifts: SpecificGift[];
    conditionalGifts: ConditionalGift[];
}

export type GiftType = "specific_item" | "pecuniary" | "charitable";

export interface BeneficiaryRef {
    type: "person" | "charity";
    fullName: string;
    charityNumber?: string;
    relationship?: string;
    addressLine1?: string;
    addressLine2?: string;
    townCity?: string;
    county?: string;
    postcode?: string;
}

export interface SpecificGift {
    id: string;
    type: GiftType;
    description: string;            // e.g. "my car", "£5,000 in cash"
    amountMinorUnits?: number;
    beneficiary: BeneficiaryRef;
}

export interface ConditionalGift extends SpecificGift {
    conditionText: string;          // e.g. "if my sister survives me by 30 days"
}

export interface ResidueSection {
    hasResidueGift: boolean;        // should be true
    primaryBeneficiaries: ResidueShare[];
    fallbackBeneficiaries: ResidueShare[];
}

export interface ResidueShare {
    beneficiary: BeneficiaryRef;
    percentage: number;             // must total 100 per tier
}

export interface FuneralSection {
    includeFuneralWishes: boolean;
    cremationOrBurial?: "cremation" | "burial" | "no_preference";
    organDonationNote?: string;
    otherWishes?: string;           // non-binding wishes
}

export interface CapacityCheck {
    understandsEffectOfWill: boolean;
    understandsNatureOfEstate: boolean;
    understandsPotentialClaimants: boolean;
    seriousDiagnosisAffectingMind: boolean;
    assistedByAnotherPerson: boolean;
    assistantIsBeneficiary: boolean;
    notes?: string;
}

export interface ExecutionPlan {
    signingLocation?: string;
    plannedSignDate?: string;
    witnesses: WitnessPlan[];
}

export interface WitnessPlan {
    fullName: string;
    relationship?: string;
    ageKnownOver18: boolean;         // should be 18+
    isBeneficiaryOrSpouseOfBeneficiary: boolean; // must be false
}

export interface Acknowledgements {
    readSigningInstructions: boolean;
    understandNeedForTwoWitnesses: boolean;
    understandBeneficiaryWitnessRisk: boolean;
    understandWillRevokesPrevious: boolean;
    confirmInformationTrue: boolean;
}

// Validation result type
export interface ValidationResult {
    valid: boolean;
    errors: string[];
}

// Marital status options for UI
export const MARITAL_STATUS_OPTIONS = [
    { value: "single", label: "Single" },
    { value: "married", label: "Married" },
    { value: "civil_partnership", label: "Civil Partnership" },
    { value: "divorced", label: "Divorced" },
    { value: "widowed", label: "Widowed" },
    { value: "separated", label: "Separated" },
    { value: "cohabiting", label: "Cohabiting" },
] as const;

// Gift type options for UI
export const GIFT_TYPE_OPTIONS = [
    { value: "specific_item", label: "Specific Item" },
    { value: "pecuniary", label: "Money (Pecuniary)" },
    { value: "charitable", label: "Charitable Donation" },
] as const;
