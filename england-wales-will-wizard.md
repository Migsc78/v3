England & Wales Will Wizard (Rules‑Only)
This document specifies a pure rules-based will wizard for England & Wales. No LLM is required; the app uses fixed templates and deterministic validation to produce a printable will document and signing instructions.
​

1. Scope and assumptions
Jurisdiction: England & Wales only.
​

Target: simple single will (not mirror, not complex trusts).

Not supported (wizard must stop and advise “see a solicitor”):

Foreign real estate or non‑UK domicile issues.
​

Business interests needing bespoke provisions.
​

Disabled or vulnerable beneficiaries needing trusts.
​

Complex family disputes or tax planning.
​

2. Data model
Use these interfaces as your single source of truth for forms, server models, and validation.

ts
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
  over18: boolean;              // must be true [web:11]
  actsVoluntarily: boolean;     // must be true [web:11]
  understandsWillConcept: boolean; // must be true [web:11][web:10]
  jurisdictionConfirmed: boolean;  // “I am making this will under the law of England & Wales”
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
  ageKnownOver18: boolean;        // should be true [web:11][web:20]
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
  description: string;            // e.g. “my car”, “£5,000 in cash” [web:10][web:82]
  amountMinorUnits?: number;
  beneficiary: BeneficiaryRef;
}

export interface ConditionalGift extends SpecificGift {
  conditionText: string;          // e.g. “if my sister survives me by 30 days”
}

export interface ResidueSection {
  hasResidueGift: boolean;        // should be true [web:10][web:53]
  primaryBeneficiaries: ResidueShare[];
  fallbackBeneficiaries: ResidueShare[];
}

export interface ResidueShare {
  beneficiary: BeneficiaryRef;
  percentage: number;             // must total 100 per tier [web:53][web:71]
}

export interface FuneralSection {
  includeFuneralWishes: boolean;
  cremationOrBurial?: "cremation" | "burial" | "no_preference";
  organDonationNote?: string;
  otherWishes?: string;           // non-binding wishes [web:20]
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
  ageKnownOver18: boolean;         // should be 18+ [web:11][web:20]
  isBeneficiaryOrSpouseOfBeneficiary: boolean; // must be false [web:11][web:20]
}

export interface Acknowledgements {
  readSigningInstructions: boolean;
  understandNeedForTwoWitnesses: boolean;
  understandBeneficiaryWitnessRisk: boolean;
  understandWillRevokesPrevious: boolean;
  confirmInformationTrue: boolean;
}
3. Validation logic
Implement these pure functions; they decide whether the wizard can continue or must show an error / “see a solicitor” message.

ts
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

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

export function validateResidue(r: ResidueSection): string[] {
  const errors: string[] = [];
  if (!r.hasResidueGift) {
    errors.push("You must say who receives the residue of your estate.");
  }
  const primaryTotal = r.primaryBeneficiaries
    .reduce((sum, s) => sum + s.percentage, 0);
  if (primaryTotal !== 100) {
    errors.push("Primary residue shares must total 100%.");
  }
  return errors;
}

export function validateExecutionPlan(p: ExecutionPlan): string[] {
  const errors: string[] = [];
  if (!p.witnesses || p.witnesses.length !== 2) {
    errors.push("You must plan to sign in the presence of two witnesses.");
  }
  for (const w of p.witnesses) {
    if (!w.ageKnownOver18) {
      errors.push(`Witness ${w.fullName} should be 18 or over.`);
    }
    if (w.isBeneficiaryOrSpouseOfBeneficiary) {
      errors.push(
        `Witness ${w.fullName} must not be a beneficiary or their spouse/civil partner.`
      );
    }
  }
  return errors;
}

export function validateExecutors(executors: Executor[]): string[] {
  const errors: string[] = [];
  if (!executors.length) {
    errors.push("You must appoint at least one executor.");
  }
  return errors;
}

export function validateWillInstructions(data: WillInstructionSet): ValidationResult {
  const errors: string[] = [];
  errors.push(...validateEligibility(data.eligibility));
  if (isComplex(data.complexityTriage)) {
    errors.push("Your situation is too complex for this online will service.");
  }
  errors.push(...validateExecutors(data.executors));
  errors.push(...validateResidue(data.residue));
  errors.push(...validateExecutionPlan(data.executionPlan));
  return { valid: errors.length === 0, errors };
}
Behaviour:

If !valid, show errors and do not generate a will.

If isComplex(...) is true, bypass generation and show a static “Please see a solicitor, this service is for simple wills only” page.
​

4. Document templates (string assembly only)
The will output is constructed by concatenating static sections and interpolating fields from WillInstructionSet. Keep everything deterministic.

4.1. Will header and revocation
text
THIS IS THE LAST WILL AND TESTAMENT of {{testator.fullName}} of
{{testator.addressLine1}}{{optional(", " + testator.addressLine2)}},
{{testator.townCity}}{{optional(", " + testator.county)}}
{{testator.postcode}} (“I”, “me” or “my”).

1. REVOCATION OF EARLIER WILLS
I revoke all former wills and codicils I have previously made.
[The revocation clause reflects standard practice for new wills in England & Wales.]
​

4.2. Executors section
text
2. APPOINTMENT OF EXECUTORS
I appoint the following person(s) to be the executor(s) of this will:

{{for each executor where !isReserveExecutor}}
- {{fullName}} of {{address}} ({{relationship || "no stated relationship"}})
{{end}}

{{if any reserve executors}}
If any of the person(s) named above are unable or unwilling to act,
I appoint the following person(s) as substitute executor(s):

{{for each executor where isReserveExecutor}}
- {{fullName}} of {{address}} ({{relationship || "no stated relationship"}})
{{end}}
{{endif}}
[Appointing one or more executors is standard and required for practical administration.]
​

4.3. Guardians section (optional)
text
3. GUARDIANS FOR MINOR CHILDREN
{{if guardians.applicable && guardians.guardians.length}}
If at my death any of my children are under the age of 18 and there is
no surviving person with parental responsibility for them, I appoint
the following person(s) to be guardian(s) of such minor children:

{{for each guardian}}
- {{fullName}} of {{address}} ({{relationship || "no stated relationship"}})
{{end}}

{{if guardians.notesForGuardians}}
I express the following non-binding wishes for my guardians:
"{{guardians.notesForGuardians}}"
{{endif}}
{{else}}
I do not make any guardianship appointment in this will.
{{endif}}
[Guardianship appointments for children under 18 are common and recommended.]
​

4.4. Specific and conditional gifts
text
4. SPECIFIC GIFTS
{{if gifts.specificGifts.length}}
I give the following specific gifts:

{{for each gift in gifts.specificGifts}}
- I give {{description}} to {{beneficiary.fullName}}
  ({{beneficiary.relationship || beneficiary.type}}).
{{end}}
{{else}}
I do not make any specific gifts in this will.
{{endif}}

5. CONDITIONAL GIFTS
{{if gifts.conditionalGifts.length}}
I make the following gifts subject to the conditions stated:

{{for each gift in gifts.conditionalGifts}}
- I give {{description}} to {{beneficiary.fullName}}
  ({{beneficiary.relationship || beneficiary.type}}) if {{conditionText}}.
{{end}}
{{else}}
I do not make any conditional gifts in this will.
{{endif}}
[Specific and conditional gifts follow common UK practice for legacies and bequests.]
​

4.5. Residuary estate
text
6. RESIDUE OF MY ESTATE
The residue of my estate shall consist of everything I own or am
entitled to at my death, after payment of my debts, funeral and
testamentary expenses, tax and the gifts above.

{{if residue.hasResidueGift}}
Subject to the provisions of this will, I give my residuary estate as
follows:

PRIMARY GIFT OF RESIDUE
{{for each share in residue.primaryBeneficiaries}}
- {{percentage}}% to {{beneficiary.fullName}}
  ({{beneficiary.relationship || beneficiary.type}}).
{{end}}

{{if residue.fallbackBeneficiaries.length}}
FALLBACK GIFT OF RESIDUE
If none of my primary residuary beneficiary(ies) take a share of my
residuary estate (for example because they do not survive me), I give
my residuary estate instead as follows:

{{for each share in residue.fallbackBeneficiaries}}
- {{percentage}}% to {{beneficiary.fullName}}
  ({{beneficiary.relationship || beneficiary.type}}).
{{end}}
{{endif}}
{{else}}
I have not specified who should receive the residue of my estate.
{{endif}}
[Defining who receives the residue avoids partial intestacy and is standard practice.]
​

4.6. Funeral and organ donation wishes
text
7. FUNERAL AND OTHER WISHES
The following wishes are an expression of my preferences only and are
not intended to be legally binding:

{{if funeral.includeFuneralWishes}}
{{if funeral.cremationOrBurial === "cremation"}}
- I would prefer to be cremated.
{{elseif funeral.cremationOrBurial === "burial"}}
- I would prefer to be buried.
{{endif}}

{{if funeral.organDonationNote}}
- Organ donation: {{funeral.organDonationNote}}
{{endif}}

{{if funeral.otherWishes}}
- Other wishes: "{{funeral.otherWishes}}"
{{endif}}
{{else}}
I make no specific funeral or organ donation wishes in this will.
{{endif}}
[Funeral wishes in wills are usually expressed as non-binding preferences.]
​

4.7. Execution block (signature and witnesses)
text
SIGNED as a will by me, {{testator.fullName}},
in the presence of the two witnesses who have signed below:

______________________________
Signature of testator

Dated: _______________________

Witness 1:
Name: {{executionPlan.witnesses[0].fullName}}
Address: ________________________________
          ________________________________
Occupation: _____________________________
Signature: ______________________________

Witness 2:
Name: {{executionPlan.witnesses[1].fullName}}
Address: ________________________________
          ________________________________
Occupation: _____________________________
Signature: ______________________________
[The execution block aligns with the need for the testator and two witnesses to sign the same document.]
​

5. Signing instructions (static checklist page)
Generate a separate static page with instructions (not AI text):

SIGNING INSTRUCTIONS (ENGLAND & WALES)

For this will to be legally valid you must:

1. Be 18 or over, making the will voluntarily and of sound mind.[web:11][web:20]

2. Sign the will in writing:
   - Print the will.
   - Do not make handwritten changes after printing.

3. Sign the will in the presence of two independent witnesses:
   - Both witnesses must be present at the same time and have a clear
     view of you signing.
   - Each witness must then sign the will in your presence.
   - All three of you should sign the same document.[web:11][web:20]

4. Choose suitable witnesses:
   - Each witness should be 18 or over and of sound mind.[web:11][web:20]
   - A witness (or their spouse/civil partner) must NOT be a
     beneficiary in the will, or they could lose their inheritance.[web:11][web:20]

5. After signing:
   - Store the original signed will safely.
   - Tell your executors where the original is kept.

If you are unsure about any step or if your circumstances are complex,
you should seek advice from a solicitor in England & Wales.
6. Wizard flow (high level)
Implement a multi-step wizard roughly in this sequence:

Eligibility & jurisdiction

Complexity triage (stop if complex)

Testator details

Executors (enforce at least one)

Children and guardians

Gifts (specific, conditional, charities)

Residue (must total 100%)

Funeral wishes

Capacity & red flags (optionally show “see a solicitor” banner)

Execution plan (witness planning, enforce 2 non‑beneficiaries)

Acknowledgements and final validation

Generate will document + separate signing instructions PDF/page

All generation is string templating using the sections above, no LLM.