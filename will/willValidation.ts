// Validation functions for UK Legal Will & Testament Generator
// Pure functions implementing section 3 of the specification

import type {
    Eligibility,
    ComplexityTriage,
    ResidueSection,
    ExecutionPlan,
    Executor,
    WillInstructionSet,
    ValidationResult,
    Acknowledgements,
    CapacityCheck,
} from './willTypes';

/**
 * Validates eligibility requirements - hard legal gates
 * All conditions must be true for a valid will
 */
export function validateEligibility(e: Eligibility): string[] {
    const errors: string[] = [];
    if (!e.jurisdictionConfirmed)
        errors.push("Jurisdiction must be England & Wales.");
    if (!e.over18)
        errors.push("You must be at least 18 to make a will using this service.");
    if (!e.actsVoluntarily)
        errors.push("The will must be made voluntarily, without pressure.");
    if (!e.understandsWillConcept)
        errors.push("You must understand what a will is and what it does.");
    return errors;
}

/**
 * Checks if the situation is too complex for this service
 * Any true value means the user should see a solicitor
 */
export function isComplex(c: ComplexityTriage): boolean {
    return (
        c.foreignRealEstate ||
        c.multipleJurisdictions ||
        c.businessInterests ||
        c.trustsRequired ||
        c.disabledOrVulnerableBeneficiaries ||
        c.disputedFamilySituation ||
        c.wantsTaxPlanningAdvice
    );
}

/**
 * Gets specific complexity reasons for display
 */
export function getComplexityReasons(c: ComplexityTriage): string[] {
    const reasons: string[] = [];
    if (c.foreignRealEstate) reasons.push("Foreign real estate ownership");
    if (c.multipleJurisdictions) reasons.push("Multiple jurisdictions involved");
    if (c.businessInterests) reasons.push("Business interests requiring special provisions");
    if (c.trustsRequired) reasons.push("Trusts or complex arrangements needed");
    if (c.disabledOrVulnerableBeneficiaries) reasons.push("Disabled or vulnerable beneficiaries");
    if (c.disputedFamilySituation) reasons.push("Disputed family situation");
    if (c.wantsTaxPlanningAdvice) reasons.push("Tax planning advice needed");
    return reasons;
}

/**
 * Validates residue section - shares must total 100%
 */
export function validateResidue(r: ResidueSection): string[] {
    const errors: string[] = [];
    if (!r.hasResidueGift) {
        errors.push("You must say who receives the residue of your estate.");
    }
    if (r.hasResidueGift && r.primaryBeneficiaries.length === 0) {
        errors.push("You must add at least one primary beneficiary for the residue.");
    }
    const primaryTotal = r.primaryBeneficiaries
        .reduce((sum, s) => sum + s.percentage, 0);
    if (r.hasResidueGift && primaryTotal !== 100) {
        errors.push(`Primary residue shares must total 100% (currently ${primaryTotal}%).`);
    }
    // Fallback beneficiaries should also total 100% if any are specified
    if (r.fallbackBeneficiaries.length > 0) {
        const fallbackTotal = r.fallbackBeneficiaries
            .reduce((sum, s) => sum + s.percentage, 0);
        if (fallbackTotal !== 100) {
            errors.push(`Fallback residue shares must total 100% (currently ${fallbackTotal}%).`);
        }
    }
    return errors;
}

/**
 * Validates execution plan - must have 2 valid witnesses
 */
export function validateExecutionPlan(p: ExecutionPlan): string[] {
    const errors: string[] = [];
    if (!p.witnesses || p.witnesses.length !== 2) {
        errors.push("You must plan to sign in the presence of two witnesses.");
    }
    if (p.witnesses) {
        for (const w of p.witnesses) {
            if (!w.ageKnownOver18) {
                errors.push(`Witness ${w.fullName || "(unnamed)"} should be 18 or over.`);
            }
            if (w.isBeneficiaryOrSpouseOfBeneficiary) {
                errors.push(
                    `Witness ${w.fullName || "(unnamed)"} must not be a beneficiary or their spouse/civil partner.`
                );
            }
        }
    }
    return errors;
}

/**
 * Validates executors - at least one required
 */
export function validateExecutors(executors: Executor[]): string[] {
    const errors: string[] = [];
    if (!executors || executors.length === 0) {
        errors.push("You must appoint at least one executor.");
    }
    // Check that primary executors exist (not just reserves)
    const primaryExecutors = executors?.filter(e => !e.isReserveExecutor) || [];
    if (executors && executors.length > 0 && primaryExecutors.length === 0) {
        errors.push("You must have at least one primary executor (not just reserves).");
    }
    return errors;
}

/**
 * Validates acknowledgements - all must be true
 */
export function validateAcknowledgements(a: Acknowledgements): string[] {
    const errors: string[] = [];
    if (!a.readSigningInstructions)
        errors.push("You must confirm you have read the signing instructions.");
    if (!a.understandNeedForTwoWitnesses)
        errors.push("You must confirm you understand the need for two witnesses.");
    if (!a.understandBeneficiaryWitnessRisk)
        errors.push("You must confirm you understand the beneficiary witness risk.");
    if (!a.understandWillRevokesPrevious)
        errors.push("You must confirm you understand this will revokes all previous wills.");
    if (!a.confirmInformationTrue)
        errors.push("You must confirm all information provided is true.");
    return errors;
}

/**
 * Checks capacity - returns warnings (not blocking errors)
 */
export function checkCapacityWarnings(c: CapacityCheck): string[] {
    const warnings: string[] = [];
    if (!c.understandsEffectOfWill)
        warnings.push("Consider seeking advice if you're unsure about the effect of making a will.");
    if (!c.understandsNatureOfEstate)
        warnings.push("Consider seeking advice if you're unsure about the nature of your estate.");
    if (!c.understandsPotentialClaimants)
        warnings.push("Consider seeking advice if you're unsure about who might have claims on your estate.");
    if (c.seriousDiagnosisAffectingMind)
        warnings.push("If you have a diagnosis affecting your mental capacity, we strongly recommend seeking legal advice.");
    if (c.assistedByAnotherPerson && c.assistantIsBeneficiary)
        warnings.push("WARNING: You are being assisted by someone who is also a beneficiary. This could raise concerns about the validity of your will.");
    return warnings;
}

/**
 * Master validation function - orchestrates all validations
 */
export function validateWillInstructions(data: WillInstructionSet): ValidationResult {
    const errors: string[] = [];

    // Eligibility must pass
    errors.push(...validateEligibility(data.eligibility));

    // Complexity check
    if (isComplex(data.complexityTriage)) {
        errors.push("Your situation is too complex for this online will service. Please see a solicitor.");
    }

    // Executors validation
    errors.push(...validateExecutors(data.executors));

    // Residue validation
    errors.push(...validateResidue(data.residue));

    // Execution plan validation
    errors.push(...validateExecutionPlan(data.executionPlan));

    // Acknowledgements validation
    errors.push(...validateAcknowledgements(data.acknowledgements));

    return { valid: errors.length === 0, errors };
}

/**
 * Validates a single step before proceeding to the next
 */
export function validateStep(step: number, data: Partial<WillInstructionSet>): ValidationResult {
    const errors: string[] = [];

    switch (step) {
        case 1: // Eligibility & Jurisdiction
            if (data.eligibility) {
                errors.push(...validateEligibility(data.eligibility));
            }
            break;

        case 2: // Complexity Triage
            if (data.complexityTriage && isComplex(data.complexityTriage)) {
                errors.push("Your situation requires professional legal advice.");
            }
            break;

        case 3: // Testator Details
            if (!data.testator?.fullName) errors.push("Full name is required.");
            if (!data.testator?.addressLine1) errors.push("Address is required.");
            if (!data.testator?.townCity) errors.push("Town/City is required.");
            if (!data.testator?.postcode) errors.push("Postcode is required.");
            if (!data.testator?.maritalStatus) errors.push("Marital status is required.");
            break;

        case 4: // Executors
            if (data.executors) {
                errors.push(...validateExecutors(data.executors));
            }
            break;

        case 5: // Guardians
            // Guardians are optional unless hasChildrenUnder18
            if (data.testator?.hasChildrenUnder18 &&
                data.guardians?.applicable &&
                (!data.guardians.guardians || data.guardians.guardians.length === 0)) {
                errors.push("You should appoint at least one guardian for your minor children.");
            }
            break;

        case 6: // Specific Gifts
            // Optional - no validation needed
            break;

        case 7: // Residue
            if (data.residue) {
                errors.push(...validateResidue(data.residue));
            }
            break;

        case 8: // Funeral Wishes
            // Optional - no validation needed
            break;

        case 9: // Capacity Check
            if (data.capacityCheck) {
                if (!data.capacityCheck.understandsEffectOfWill)
                    errors.push("You must confirm you understand the effect of making this will.");
                if (!data.capacityCheck.understandsNatureOfEstate)
                    errors.push("You must confirm you understand the nature and value of your estate.");
                if (!data.capacityCheck.understandsPotentialClaimants)
                    errors.push("You must confirm you understand who might have a claim on your estate.");
            }
            break;

        case 10: // Execution Plan (Witnesses)
            if (data.executionPlan) {
                errors.push(...validateExecutionPlan(data.executionPlan));
            }
            break;

        case 11: // Acknowledgements
            if (data.acknowledgements) {
                errors.push(...validateAcknowledgements(data.acknowledgements));
            }
            break;
    }

    return { valid: errors.length === 0, errors };
}
