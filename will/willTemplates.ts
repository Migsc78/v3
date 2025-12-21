// Will document templates for UK Legal Will & Testament Generator
// String assembly only - no LLM involved
// Based on section 4 of england-wales-will-wizard.md

import type {
    WillInstructionSet,
    Executor,
    Guardian,
    SpecificGift,
    ConditionalGift,
    ResidueShare,
} from './willTypes';

/**
 * Helper to format optional text with prefix
 */
function optional(prefix: string, value?: string): string {
    return value ? `${prefix}${value}` : '';
}

/**
 * Format a full UK address
 */
function formatAddress(
    addressLine1: string,
    addressLine2?: string,
    townCity?: string,
    county?: string,
    postcode?: string
): string {
    const parts = [
        addressLine1,
        addressLine2,
        townCity,
        county,
        postcode
    ].filter(Boolean);
    return parts.join(', ');
}

/**
 * 4.1 Will header and revocation clause
 */
export function generateHeader(data: WillInstructionSet): string {
    const { testator } = data;
    const address = formatAddress(
        testator.addressLine1,
        testator.addressLine2,
        testator.townCity,
        testator.county,
        testator.postcode
    );

    return `THIS IS THE LAST WILL AND TESTAMENT of ${testator.fullName} of
${address} ("I", "me" or "my").

1. REVOCATION OF EARLIER WILLS
I revoke all former wills and codicils I have previously made.`;
}

/**
 * 4.2 Executors section
 */
export function generateExecutorsSection(executors: Executor[]): string {
    const primaryExecutors = executors.filter(e => !e.isReserveExecutor);
    const reserveExecutors = executors.filter(e => e.isReserveExecutor);

    let text = `2. APPOINTMENT OF EXECUTORS
I appoint the following person(s) to be the executor(s) of this will:

`;

    for (const executor of primaryExecutors) {
        const address = formatAddress(
            executor.addressLine1,
            executor.addressLine2,
            executor.townCity,
            executor.county,
            executor.postcode
        );
        const relationship = executor.relationship || 'no stated relationship';
        text += `- ${executor.fullName} of ${address} (${relationship})\n`;
    }

    if (reserveExecutors.length > 0) {
        text += `
If any of the person(s) named above are unable or unwilling to act,
I appoint the following person(s) as substitute executor(s):

`;
        for (const executor of reserveExecutors) {
            const address = formatAddress(
                executor.addressLine1,
                executor.addressLine2,
                executor.townCity,
                executor.county,
                executor.postcode
            );
            const relationship = executor.relationship || 'no stated relationship';
            text += `- ${executor.fullName} of ${address} (${relationship})\n`;
        }
    }

    return text;
}

/**
 * 4.3 Guardians section (optional)
 */
export function generateGuardiansSection(data: WillInstructionSet): string {
    const { guardians } = data;

    let text = `3. GUARDIANS FOR MINOR CHILDREN\n`;

    if (guardians.applicable && guardians.guardians.length > 0) {
        text += `If at my death any of my children are under the age of 18 and there is
no surviving person with parental responsibility for them, I appoint
the following person(s) to be guardian(s) of such minor children:

`;
        for (const guardian of guardians.guardians) {
            const address = formatAddress(
                guardian.addressLine1,
                guardian.addressLine2,
                guardian.townCity,
                guardian.county,
                guardian.postcode
            );
            const relationship = guardian.relationship || 'no stated relationship';
            text += `- ${guardian.fullName} of ${address} (${relationship})\n`;
        }

        if (guardians.notesForGuardians) {
            text += `
I express the following non-binding wishes for my guardians:
"${guardians.notesForGuardians}"
`;
        }
    } else {
        text += `I do not make any guardianship appointment in this will.\n`;
    }

    return text;
}

/**
 * 4.4 Specific gifts section
 */
export function generateSpecificGiftsSection(gifts: SpecificGift[]): string {
    let text = `4. SPECIFIC GIFTS\n`;

    if (gifts.length > 0) {
        text += `I give the following specific gifts:

`;
        for (const gift of gifts) {
            const beneficiaryDesc = gift.beneficiary.relationship || gift.beneficiary.type;
            text += `- I give ${gift.description} to ${gift.beneficiary.fullName} (${beneficiaryDesc}).\n`;
        }
    } else {
        text += `I do not make any specific gifts in this will.\n`;
    }

    return text;
}

/**
 * 4.4 Conditional gifts section
 */
export function generateConditionalGiftsSection(gifts: ConditionalGift[]): string {
    let text = `5. CONDITIONAL GIFTS\n`;

    if (gifts.length > 0) {
        text += `I make the following gifts subject to the conditions stated:

`;
        for (const gift of gifts) {
            const beneficiaryDesc = gift.beneficiary.relationship || gift.beneficiary.type;
            text += `- I give ${gift.description} to ${gift.beneficiary.fullName} (${beneficiaryDesc}) if ${gift.conditionText}.\n`;
        }
    } else {
        text += `I do not make any conditional gifts in this will.\n`;
    }

    return text;
}

/**
 * 4.5 Residuary estate section
 */
export function generateResidueSection(data: WillInstructionSet): string {
    const { residue } = data;

    let text = `6. RESIDUE OF MY ESTATE
The residue of my estate shall consist of everything I own or am
entitled to at my death, after payment of my debts, funeral and
testamentary expenses, tax and the gifts above.

`;

    if (residue.hasResidueGift) {
        text += `Subject to the provisions of this will, I give my residuary estate as
follows:

PRIMARY GIFT OF RESIDUE
`;
        for (const share of residue.primaryBeneficiaries) {
            const beneficiaryDesc = share.beneficiary.relationship || share.beneficiary.type;
            text += `- ${share.percentage}% to ${share.beneficiary.fullName} (${beneficiaryDesc}).\n`;
        }

        if (residue.fallbackBeneficiaries.length > 0) {
            text += `
FALLBACK GIFT OF RESIDUE
If none of my primary residuary beneficiary(ies) take a share of my
residuary estate (for example because they do not survive me), I give
my residuary estate instead as follows:

`;
            for (const share of residue.fallbackBeneficiaries) {
                const beneficiaryDesc = share.beneficiary.relationship || share.beneficiary.type;
                text += `- ${share.percentage}% to ${share.beneficiary.fullName} (${beneficiaryDesc}).\n`;
            }
        }
    } else {
        text += `I have not specified who should receive the residue of my estate.\n`;
    }

    return text;
}

/**
 * 4.6 Funeral and organ donation wishes
 */
export function generateFuneralSection(data: WillInstructionSet): string {
    const { funeral } = data;

    let text = `7. FUNERAL AND OTHER WISHES
The following wishes are an expression of my preferences only and are
not intended to be legally binding:

`;

    if (funeral.includeFuneralWishes) {
        if (funeral.cremationOrBurial === 'cremation') {
            text += `- I would prefer to be cremated.\n`;
        } else if (funeral.cremationOrBurial === 'burial') {
            text += `- I would prefer to be buried.\n`;
        }

        if (funeral.organDonationNote) {
            text += `- Organ donation: ${funeral.organDonationNote}\n`;
        }

        if (funeral.otherWishes) {
            text += `- Other wishes: "${funeral.otherWishes}"\n`;
        }
    } else {
        text += `I make no specific funeral or organ donation wishes in this will.\n`;
    }

    return text;
}

/**
 * 4.7 Execution block (signature and witnesses)
 */
export function generateExecutionBlock(data: WillInstructionSet): string {
    const { testator, executionPlan } = data;
    const witness1 = executionPlan.witnesses[0];
    const witness2 = executionPlan.witnesses[1];

    return `SIGNED as a will by me, ${testator.fullName},
in the presence of the two witnesses who have signed below:

______________________________
Signature of testator

Dated: _______________________

Witness 1:
Name: ${witness1?.fullName || '________________________________'}
Address: ________________________________
          ________________________________
Occupation: _____________________________
Signature: ______________________________

Witness 2:
Name: ${witness2?.fullName || '________________________________'}
Address: ________________________________
          ________________________________
Occupation: _____________________________
Signature: ______________________________`;
}

/**
 * 4.8 Verification and Digital Integrity (World-Class Improvement)
 */
export function generateVerificationSection(fingerprint?: string): string {
    return `8. DIGITAL VERIFICATION & INTEGRITY
This document has been protected by the LifeVault Proof of Intent (PoI) protocol.

Digital Fingerprint: ${fingerprint || 'GENERATING...'}
Status: SECURE - ENCRYPTED AT REST

To verify the authenticity of this will, scan the QR code associated with 
this vault entry or visit the LifeVault Authenticity portal.`;
}

/**
 * Generate the complete will document
 */
export function generateWillDocument(data: WillInstructionSet, fingerprint?: string): string {
    const sections = [
        generateHeader(data),
        '',
        generateExecutorsSection(data.executors),
        '',
        generateGuardiansSection(data),
        '',
        generateSpecificGiftsSection(data.gifts.specificGifts),
        '',
        generateConditionalGiftsSection(data.gifts.conditionalGifts),
        '',
        generateResidueSection(data),
        '',
        generateFuneralSection(data),
        '',
        generateExecutionBlock(data),
        '',
        generateVerificationSection(fingerprint),
    ];

    return sections.join('\n');
}

/**
 * Generate will document as HTML for better formatting in PDF
 */
export function generateWillDocumentHTML(data: WillInstructionSet, fingerprint?: string): string {
    const plainText = generateWillDocument(data, fingerprint);

    // Convert to HTML with proper formatting
    const lines = plainText.split('\n');
    let html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Last Will and Testament - ${data.testator.fullName}</title>
  <style>
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 12pt;
      line-height: 1.6;
      max-width: 800px;
      margin: 40px auto;
      padding: 40px;
      background: white;
      color: #1a1a1a;
    }
    h1 {
      font-size: 18pt;
      text-align: center;
      margin-bottom: 30px;
      text-transform: uppercase;
      letter-spacing: 2px;
    }
    h2 {
      font-size: 14pt;
      margin-top: 24px;
      margin-bottom: 12px;
      text-transform: uppercase;
    }
    p {
      margin-bottom: 12px;
      text-align: justify;
    }
    ul {
      margin-left: 20px;
    }
    li {
      margin-bottom: 8px;
    }
    .signature-line {
      border-bottom: 1px solid #000;
      height: 30px;
      margin: 10px 0;
    }
    .signature-section {
      margin-top: 40px;
      page-break-inside: avoid;
    }
    .witness-block {
      margin-top: 20px;
      margin-bottom: 20px;
    }
    .security-footer {
      margin-top: 60px;
      padding: 20px;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
    }
    .security-badge {
      display: inline-block;
      padding: 4px 8px;
      background: #059669;
      color: white;
      font-weight: bold;
      border-radius: 4px;
      font-size: 10pt;
      margin-bottom: 10px;
    }
    .fingerprint {
      font-family: monospace;
      color: #64748b;
      font-size: 9pt;
      word-break: break-all;
    }
  </style>
</head>
<body>
`;

    let inList = false;

    for (const line of lines) {
        const trimmed = line.trim();

        if (!trimmed) {
            if (inList) {
                html += '</ul>\n';
                inList = false;
            }
            continue;
        }

        // Section headers (numbered like "1. REVOCATION")
        if (/^\d+\.\s+[A-Z]/.test(trimmed)) {
            if (inList) {
                html += '</ul>\n';
                inList = false;
            }
            html += `<h2>${trimmed}</h2>\n`;
        }
        // Main title
        else if (trimmed.startsWith('THIS IS THE LAST WILL')) {
            html += `<h1>LAST WILL AND TESTAMENT</h1>\n<p>${trimmed}</p>\n`;
        }
        // List items
        else if (trimmed.startsWith('- ')) {
            if (!inList) {
                html += '<ul>\n';
                inList = true;
            }
            html += `<li>${trimmed.substring(2)}</li>\n`;
        }
        // Signature lines
        else if (trimmed.includes('______')) {
            html += `<div class="signature-line"></div>\n`;
        }
        // Regular text
        else {
            if (inList) {
                html += '</ul>\n';
                inList = false;
            }
            html += `<p>${trimmed}</p>\n`;
        }
    }

    if (inList) {
        html += '</ul>\n';
    }

    // Add security footer for HTML
    if (fingerprint) {
        html += `
<div class="security-footer">
    <div class="security-badge">LIFEVAULT SECURE DOCUMENT</div>
    <p><strong>Verification Details:</strong></p>
    <p class="fingerprint">Digital Fingerprint (PoI): ${fingerprint}</p>
    <p style="font-size: 9pt; color: #94a3b8;">
        This document contains a cryptographic hash verifying the integrity of the testator's intent at the time of generation.
        Unauthorized modification will invalidate this fingerprint.
    </p>
</div>`;
    }

    html += `</body>
</html>`;

    return html;
}
