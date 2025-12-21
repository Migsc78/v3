// Will module barrel export
// UK Legal Will & Testament Generator

// Types
export type {
    WillInstructionSet,
    Meta,
    Eligibility,
    ComplexityTriage,
    Testator,
    Executor,
    Guardian,
    GuardianSection,
    BeneficiaryRef,
    SpecificGift,
    ConditionalGift,
    GiftSection,
    ResidueShare,
    ResidueSection,
    FuneralSection,
    CapacityCheck,
    WitnessPlan,
    ExecutionPlan,
    Acknowledgements,
    ValidationResult,
    GiftType,
} from './willTypes';

export { MARITAL_STATUS_OPTIONS, GIFT_TYPE_OPTIONS } from './willTypes';

// Schemas
export {
    WillInstructionSetSchema,
    EligibilitySchema,
    ComplexityTriageSchema,
    TestatorSchema,
    ExecutorSchema,
    GuardianSchema,
    BeneficiaryRefSchema,
    SpecificGiftSchema,
    ConditionalGiftSchema,
    ResidueSectionSchema,
    FuneralSectionSchema,
    CapacityCheckSchema,
    ExecutionPlanSchema,
    AcknowledgementsSchema,
} from './willSchemas';

// Validation
export {
    validateEligibility,
    isComplex,
    getComplexityReasons,
    validateResidue,
    validateExecutionPlan,
    validateExecutors,
    validateAcknowledgements,
    checkCapacityWarnings,
    validateWillInstructions,
    validateStep,
} from './willValidation';

// Templates
export {
    generateWillDocument,
    generateWillDocumentHTML,
} from './willTemplates';

// Signing Instructions
export {
    generateSigningInstructions,
    generateSigningInstructionsHTML,
} from './signingInstructions';

// Generator
export {
    generateWill,
    createEmptyWillInstructionSet,
    generateGiftId,
} from './willGenerator';

export type { WillGenerationResult } from './willGenerator';

// API
export {
    generateWillAction,
    getWillAsText,
    getWillAsHTML,
    getSigningInstructionsAsText,
    getSigningInstructionsAsHTML,
} from './willApi';

export type { WillApiResponse } from './willApi';
