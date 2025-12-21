// Zod schemas for UK Legal Will & Testament Generator
// Provides runtime validation matching willTypes.ts interfaces

import { z } from 'zod';

// UK postcode regex (simplified pattern)
const UK_POSTCODE_REGEX = /^[A-Z]{1,2}[0-9][0-9A-Z]?\s?[0-9][A-Z]{2}$/i;

// Meta schema
export const MetaSchema = z.object({
    version: z.string(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime().optional(),
});

// Eligibility schema - all must be true for valid will
export const EligibilitySchema = z.object({
    over18: z.boolean(),
    actsVoluntarily: z.boolean(),
    understandsWillConcept: z.boolean(),
    jurisdictionConfirmed: z.boolean(),
});

// Complexity triage schema - any true means "see a solicitor"
export const ComplexityTriageSchema = z.object({
    foreignRealEstate: z.boolean(),
    multipleJurisdictions: z.boolean(),
    businessInterests: z.boolean(),
    trustsRequired: z.boolean(),
    disabledOrVulnerableBeneficiaries: z.boolean(),
    disputedFamilySituation: z.boolean(),
    wantsTaxPlanningAdvice: z.boolean(),
});

// Marital status enum
export const MaritalStatusSchema = z.enum([
    "single",
    "married",
    "civil_partnership",
    "divorced",
    "widowed",
    "separated",
    "cohabiting",
]);

// Testator schema
export const TestatorSchema = z.object({
    fullName: z.string().min(2, "Full name is required"),
    previousNames: z.array(z.string()).optional(),
    dateOfBirth: z.string().optional(),
    addressLine1: z.string().min(1, "Address line 1 is required"),
    addressLine2: z.string().optional(),
    townCity: z.string().min(1, "Town/City is required"),
    county: z.string().optional(),
    postcode: z.string().regex(UK_POSTCODE_REGEX, "Valid UK postcode required"),
    maritalStatus: MaritalStatusSchema,
    hasChildrenUnder18: z.boolean(),
});

// Executor schema
export const ExecutorSchema = z.object({
    fullName: z.string().min(2, "Executor name is required"),
    relationship: z.string().optional(),
    addressLine1: z.string().min(1, "Address is required"),
    addressLine2: z.string().optional(),
    townCity: z.string().min(1, "Town/City is required"),
    county: z.string().optional(),
    postcode: z.string().regex(UK_POSTCODE_REGEX, "Valid UK postcode required"),
    isProfessionalExecutor: z.boolean(),
    ageKnownOver18: z.boolean(),
    isReserveExecutor: z.boolean(),
});

// Guardian schema
export const GuardianSchema = z.object({
    fullName: z.string().min(2, "Guardian name is required"),
    relationship: z.string().optional(),
    addressLine1: z.string().min(1, "Address is required"),
    addressLine2: z.string().optional(),
    townCity: z.string().min(1, "Town/City is required"),
    county: z.string().optional(),
    postcode: z.string().regex(UK_POSTCODE_REGEX, "Valid UK postcode required"),
});

// Guardian section schema
export const GuardianSectionSchema = z.object({
    applicable: z.boolean(),
    guardians: z.array(GuardianSchema),
    notesForGuardians: z.string().optional(),
});

// Gift type enum
export const GiftTypeSchema = z.enum(["specific_item", "pecuniary", "charitable"]);

// Beneficiary reference schema
export const BeneficiaryRefSchema = z.object({
    type: z.enum(["person", "charity"]),
    fullName: z.string().min(1, "Beneficiary name is required"),
    charityNumber: z.string().optional(),
    relationship: z.string().optional(),
    addressLine1: z.string().optional(),
    addressLine2: z.string().optional(),
    townCity: z.string().optional(),
    county: z.string().optional(),
    postcode: z.string().optional(),
});

// Specific gift schema
export const SpecificGiftSchema = z.object({
    id: z.string(),
    type: GiftTypeSchema,
    description: z.string().min(1, "Gift description is required"),
    amountMinorUnits: z.number().optional(),
    beneficiary: BeneficiaryRefSchema,
});

// Conditional gift schema
export const ConditionalGiftSchema = SpecificGiftSchema.extend({
    conditionText: z.string().min(1, "Condition is required"),
});

// Gift section schema
export const GiftSectionSchema = z.object({
    specificGifts: z.array(SpecificGiftSchema),
    conditionalGifts: z.array(ConditionalGiftSchema),
});

// Residue share schema
export const ResidueShareSchema = z.object({
    beneficiary: BeneficiaryRefSchema,
    percentage: z.number().min(0).max(100),
});

// Residue section schema
export const ResidueSectionSchema = z.object({
    hasResidueGift: z.boolean(),
    primaryBeneficiaries: z.array(ResidueShareSchema),
    fallbackBeneficiaries: z.array(ResidueShareSchema),
});

// Funeral section schema
export const FuneralSectionSchema = z.object({
    includeFuneralWishes: z.boolean(),
    cremationOrBurial: z.enum(["cremation", "burial", "no_preference"]).optional(),
    organDonationNote: z.string().optional(),
    otherWishes: z.string().optional(),
});

// Capacity check schema
export const CapacityCheckSchema = z.object({
    understandsEffectOfWill: z.boolean(),
    understandsNatureOfEstate: z.boolean(),
    understandsPotentialClaimants: z.boolean(),
    seriousDiagnosisAffectingMind: z.boolean(),
    assistedByAnotherPerson: z.boolean(),
    assistantIsBeneficiary: z.boolean(),
    notes: z.string().optional(),
});

// Witness plan schema
export const WitnessPlanSchema = z.object({
    fullName: z.string().min(1, "Witness name is required"),
    relationship: z.string().optional(),
    ageKnownOver18: z.boolean(),
    isBeneficiaryOrSpouseOfBeneficiary: z.boolean(),
});

// Execution plan schema
export const ExecutionPlanSchema = z.object({
    signingLocation: z.string().optional(),
    plannedSignDate: z.string().optional(),
    witnesses: z.array(WitnessPlanSchema),
});

// Acknowledgements schema
export const AcknowledgementsSchema = z.object({
    readSigningInstructions: z.boolean(),
    understandNeedForTwoWitnesses: z.boolean(),
    understandBeneficiaryWitnessRisk: z.boolean(),
    understandWillRevokesPrevious: z.boolean(),
    confirmInformationTrue: z.boolean(),
});

// Complete WillInstructionSet schema
export const WillInstructionSetSchema = z.object({
    jurisdiction: z.literal("england_wales"),
    meta: MetaSchema,
    eligibility: EligibilitySchema,
    complexityTriage: ComplexityTriageSchema,
    testator: TestatorSchema,
    executors: z.array(ExecutorSchema),
    guardians: GuardianSectionSchema,
    gifts: GiftSectionSchema,
    residue: ResidueSectionSchema,
    funeral: FuneralSectionSchema,
    capacityCheck: CapacityCheckSchema,
    executionPlan: ExecutionPlanSchema,
    acknowledgements: AcknowledgementsSchema,
});

// Type inference helpers
export type WillInstructionSetInput = z.infer<typeof WillInstructionSetSchema>;
