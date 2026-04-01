import { DocumentData, DocType } from "../types";

const BACKEND_UNAVAILABLE_MESSAGE =
    "Local OCR backend is unavailable on http://127.0.0.1:8000. Start it with `npm run backend` or `npm run dev`.";

const PASSPORT_NATIONALITY_LABELS: Record<string, string> = {
    ZAF: "South Africa",
};

const normalizePassportCountryCode = (value?: string): string | undefined => {
    if (!value) return undefined;

    const cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!cleaned) return undefined;

    const substitutions: Record<string, string> = {
        "0": "O",
        "1": "I",
        "2": "Z",
        "5": "S",
        "6": "G",
        "8": "B",
    };

    const normalized = cleaned
        .slice(0, 3)
        .split("")
        .map((char) => substitutions[char] || char)
        .join("");

    return normalized || undefined;
};

const formatPassportNationality = (value?: string): string | undefined => {
    const normalizedCode = normalizePassportCountryCode(value);
    if (!normalizedCode) return value;
    return PASSPORT_NATIONALITY_LABELS[normalizedCode] || normalizedCode;
};

const titleCaseWords = (value?: string): string | undefined => {
    if (!value) return undefined;
    return value
        .split(/[\s_-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
        .join(" ");
};

const extractBackendErrorMessage = (rawBody: string): string | null => {
    const trimmed = rawBody.trim();
    if (!trimmed) return null;

    try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed?.detail === "string" && parsed.detail.trim()) return parsed.detail.trim();
        if (typeof parsed?.error === "string" && parsed.error.trim()) return parsed.error.trim();
        if (typeof parsed?.message === "string" && parsed.message.trim()) return parsed.message.trim();
    } catch {
        // Fall back to plain-text heuristics below.
    }

    if (/ECONNREFUSED|proxy error|127\.0\.0\.1:8000|connect ECONNREFUSED/i.test(trimmed)) {
        return BACKEND_UNAVAILABLE_MESSAGE;
    }

    return trimmed.slice(0, 240);
};

/**
 * Parses Machine Readable Zone (MRZ) from passport OCR text.
 * TD3 Format (Passports): 2 lines, 44 chars each.
 */
const parseMRZ = (text: string): Partial<DocumentData> => {
    // Normalize text: replace common OCR errors
    const normalizedText = text
        .replace(/</g, '<')  // Handle HTML entities
        .replace(/>/g, '>');

    // Find MRZ lines (lines starting with P< or containing many < chars)
    const lines = normalizedText.split('\n');
    let mrzLines: string[] = [];

    console.log("Looking for MRZ in", lines.length, "lines");

    for (const line of lines) {
        // MRZ lines are typically 30-44 chars and contain many '<'
        const cleanLine = line.replace(/\s/g, '').toUpperCase();
        // Check for MRZ pattern: P<XXX... or contains << sequence or line 2 pattern
        const isMRZLine1 = cleanLine.match(/^[PVI].?[A-Z0-9<]{3}/) || cleanLine.includes('<<');
        const isMRZLine2 = cleanLine.match(/^[A-Z0-9<]{9}[0-9<][A-Z0-9<]{3}/); // Doc# + check + country
        const hasAngleBrackets = (cleanLine.match(/</g) || []).length >= 2;

        if (cleanLine.length >= 20 && (isMRZLine1 || isMRZLine2 || hasAngleBrackets)) {
            console.log("Found MRZ candidate:", cleanLine.substring(0, 50));
            mrzLines.push(cleanLine);
        }
    }

    if (mrzLines.length < 2) {
        console.log("Not enough MRZ lines found:", mrzLines.length);
        return {};
    }

    // Take the last two MRZ-like lines (they're usually at the bottom)
    const line1 = mrzLines[mrzLines.length - 2];
    const line2 = mrzLines[mrzLines.length - 1];

    console.log("Parsing MRZ Line 1:", line1);
    console.log("Parsing MRZ Line 2:", line2);

    // Line 1: P<CTYSURNAME<<GIVENNAMES<<<<<<<<<<<<<<<<<<
    // Line 2: DOCNUMBER#CTYDOB#SEX#EXP#OPTIONAL<<<<<#CHECK

    let result: Partial<DocumentData> = {};

    // Parse Line 1
    if (line1.match(/^[PVI]/)) {
        // Find where the country code starts (after P and optional type char)
        let startIdx = 2; // Default for P< or PC
        if (line1.length > 2 && line1.charAt(1) !== '<' && !line1.match(/^[PVI][A-Z]/)) {
            startIdx = 1; // Unlikely, but fallback if type char is omitted
        }
        
        const countryCode = normalizePassportCountryCode(line1.substring(startIdx, startIdx + 3).replace(/</g, ''));
        const nameSection = line1.substring(startIdx + 3);
        const nameParts = nameSection.split('<<');

        result.countryOfIssue = countryCode;
        result.surname = nameParts[0]?.replace(/</g, ' ').trim();
        result.firstName = nameParts[1]?.replace(/</g, ' ').trim();
    }

    // Parse Line 2
    if (line2.length >= 28) {
        // Document number is first 9 chars (before check digit)
        result.documentNumber = line2.substring(0, 9).replace(/</g, '');

        // Nationality at positions 10-12
        result.nationality = formatPassportNationality(line2.substring(10, 13).replace(/</g, ''));

        // DOB at positions 13-18 (YYMMDD) - apply basic OCR corrections to numbers
        let dobRaw = line2.substring(13, 19).replace(/[OQA]/g, '0').replace(/[Il]/g, '1').replace(/[Z]/g, '2').replace(/[S]/g, '5');
        if (/^\d{6}$/.test(dobRaw)) {
            const year = parseInt(dobRaw.substring(0, 2));
            const fullYear = year > 50 ? 1900 + year : 2000 + year;
            result.dateOfBirth = `${dobRaw.substring(4, 6)}/${dobRaw.substring(2, 4)}/${fullYear}`;
        }

        // Sex at position 20
        const sexChar = line2.charAt(20);
        result.sex = sexChar === 'M' ? 'Male' : (sexChar === 'F' ? 'Female' : undefined);

        // Expiry at positions 21-26 (YYMMDD)
        let expRaw = line2.substring(21, 27).replace(/[OQA]/g, '0').replace(/[Il]/g, '1').replace(/[Z]/g, '2').replace(/[S]/g, '5');
        if (/^\d{6}$/.test(expRaw)) {
            const year = parseInt(expRaw.substring(0, 2));
            const fullYear = year > 50 ? 1900 + year : 2000 + year;
            result.expiryDate = `${expRaw.substring(4, 6)}/${expRaw.substring(2, 4)}/${fullYear}`;
        }
    }

    console.log("MRZ Parsed Result:", result);
    return result;
};

/**
 * Extracts structured data from a document image using the local Python Backend.
 */
export const extractDocumentData = async (base64Image: string, mimeType: string, userSelectedType?: DocType): Promise<Partial<DocumentData>> => {
    try {
        // Convert base64 to Blob for upload
        const byteCharacters = atob(base64Image);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: mimeType });

        // Create FormData
        const formData = new FormData();
        const extension = mimeType === 'application/pdf' ? 'pdf' : 'jpg';
        formData.append('file', blob, `upload.${extension}`);

        if (userSelectedType) {
            formData.append('doc_type', userSelectedType);
        }

        // Call Backend
        const response = await fetch('/api/analyze', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorBody = await response.text();
            const backendMessage = extractBackendErrorMessage(errorBody);
            throw new Error(
                backendMessage || `Backend error (${response.status}): ${response.statusText || 'Request failed'}`
            );
        }

        const data = await response.json();
        if (data?.error) {
            throw new Error(String(data.error));
        }
        const cleanText = data.raw_text || "";
        const isOptimized = data.is_optimized_mrz;

        // 1. Identify Document Type (fuzzy matching for OCR errors)
        let type = userSelectedType || DocType.OTHER;
        if (isOptimized) {
            type = DocType.PASSPORT;
        } else if (!userSelectedType) {
            // Fuzzy detection as fallback if user didn't select
            if (/pas+[sbepo]+rt|passeport/i.test(cleanText)) type = DocType.PASSPORT;
            else if (/driver.?s.?licen[sc]e|driving.?licen[sc]e/i.test(cleanText)) type = DocType.ID_CARD;
            else if (/insurance|policy/i.test(cleanText)) type = DocType.INSURANCE;
            else if (/will|testament/i.test(cleanText)) type = DocType.WILL;
            else if (/vehicle|logbook|v5c/i.test(cleanText)) type = DocType.VEHICLE;
            else if (/pension|annuity|retirement/i.test(cleanText)) type = DocType.PENSION;
            else if (/title|deed|land registry|conveyance/i.test(cleanText)) type = DocType.PROPERTY_DEED;
            else if (/power.?of.?attorney|lpa|attorney/i.test(cleanText)) type = DocType.LPA;
            else if (/advance.?directive|living.?will/i.test(cleanText)) type = DocType.ADVANCE_DIRECTIVE;
            else if (/financial|bank|statement/i.test(cleanText)) type = DocType.FINANCIAL;
            else if (/birth.?cert|marriage.?cert|death.?cert|certificate/i.test(cleanText)) {
                if (/birth|marriage|death/i.test(cleanText)) type = DocType.VITAL_CERT;
                else if (/insurance/i.test(cleanText)) type = DocType.INSURANCE;
                else type = DocType.OTHER;
            }
        }

        // 2. Try MRZ Parsing (always attempt, may detect passport even if type detection failed)
        let mrzData: Partial<DocumentData> = parseMRZ(cleanText);

        // If MRZ found data, it's definitely a passport (UNLESS user explicitly selected something else)
        if ((!userSelectedType || userSelectedType === DocType.OTHER) && (mrzData.documentNumber || mrzData.surname)) {
            type = DocType.PASSPORT;
        }

        // 3. Fallback Regex Extraction if MRZ failed
        let documentNumber = mrzData.documentNumber;
        let expiryDate = mrzData.expiryDate;
        let issueDate = mrzData.issueDate;
        let firstName = mrzData.firstName;
        let surname = mrzData.surname;
        let dateOfBirth = mrzData.dateOfBirth;
        let countryOfIssue = mrzData.countryOfIssue;
        let nationality = mrzData.nationality;
        let sex = mrzData.sex;
        let placeOfBirth: string | undefined;

        const metadata: any = {};

        // --- SPECIFIC EXTRACTORS ---

        // INSURANCE: Provider, Policy Type, Commencement, Coverage Type
        if (type === DocType.INSURANCE || /insurance/i.test(cleanText)) {
            console.log("Extracting Insurance fields from:", cleanText.substring(0, 800));

            // Provider (Heuristic: Coverwise specific or generic)
            if (/coverwise/i.test(cleanText)) {
                metadata.provider = "Coverwise";
            } else {
                const provMatch = cleanText.match(/(?:insurer|provider|underwritten by|issued by)[:\s]+([A-Za-z\s]{2,50})/i);
                if (provMatch) metadata.provider = provMatch[1].trim().split(/\s+(?:policy|number|period)/i)[0].trim();
            }

            // Policy Type - Capture EVERYTHING (approx 80 chars) then cleanup
            const typeMatch = cleanText.match(/policy\s*type[:\s]+(.{3,80})/i);
            if (typeMatch) {
                // Stop at next field keyword
                const val = typeMatch[1].split(/\s+(?:geographical|number|product|period|expires|other)/i)[0];
                metadata.policyType = val.trim();
            } else {
                // Fallback: Product type  
                const prodMatch = cleanText.match(/product\s*type[:\s]+(.{3,80})/i);
                if (prodMatch) {
                    const val = prodMatch[1].split(/\s+(?:policy|geographical|number|period|expires|other)/i)[0];
                    metadata.policyType = val.trim();
                }
            }

            // Commencement Date
            const commMatch = cleanText.match(/(?:period\s+of\s+insurance\s+)?commences?[:\s]+(\d{1,2}\s*[\/\-\.]\s*\d{1,2}\s*[\/\-\.]\s*\d{2,4})/i);
            if (commMatch) {
                metadata.commencementDate = commMatch[1].replace(/\s/g, '').replace(/\./g, '/').replace(/-/g, '/');
            } else {
                // Fallback: effective date, start date, cover from
                const effMatch = cleanText.match(/(?:effective|start|cover(?:age)?\s+from)[:\s]+(\d{1,2}\s*[\/\-\.]\s*\d{1,2}\s*[\/\-\.]\s*\d{2,4})/i);
                if (effMatch) metadata.commencementDate = effMatch[1].replace(/\s/g, '').replace(/\./g, '/').replace(/-/g, '/');
            }

            // Expiry Date (Insurance specific)
            const expMatch = cleanText.match(/(?:expires?|expiry\s+date|end\s+date)[:\s]+(\d{1,2}\s*[\/\-\.]\s*\d{1,2}\s*[\/\-\.]\s*\d{2,4})/i);
            if (expMatch) {
                expiryDate = expMatch[1].replace(/\s/g, '').replace(/\./g, '/').replace(/-/g, '/');
            }

            // Coverage Type / Geographical Area - Capture EVERYTHING (approx 80 chars) then cleanup
            const geoMatch = cleanText.match(/(?:geographical\s*area|coverage\s*area)[:\s]+(.{3,80})/i);
            if (geoMatch) {
                const val = geoMatch[1].split(/\s+(?:other|number|policy|product|period)/i)[0];
                metadata.coverageType = val.trim();
            }

            console.log("Insurance extraction result:", metadata);
            console.log("Insurance expiry:", expiryDate);
        }

        // PASSPORT: Issue Date
        if (!issueDate) {
            // "Date of issue" or "Data de emissao" (Portuguese)
            const issueMatch = cleanText.match(/(?:issue|issued|start date|date of issue|data de emissao)[\s:.]*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i);
            if (issueMatch) issueDate = issueMatch[1];
        }

        // WILL: Executor, Beneficiaries
        if (type === DocType.WILL || /will|testament/i.test(cleanText)) {
            // Executor: "I APPOINT [NAME] of"
            const execMatch = cleanText.match(/(?:appoint|appoints)\s+([A-Z\s]+?)\s+(?:of|to be)/i);
            if (execMatch) metadata.executor = execMatch[1].trim();

            // Beneficiaries: Look for "residue" or "give"
            const benMatch = cleanText.match(/(?:residue|beneficiar).*?(?:to)\s+([A-Z\s,]+)(?:\.|;)/i);
            if (benMatch) metadata.beneficiaries = benMatch[1].trim();
        }

        // --- GENERIC FALLBACKS ---

        // Fallback for document number
        if (!documentNumber) {
            const docMatch = cleanText.match(/(?:document|passport|policy|certificate).?(?:no|number|#)?[\s:.]*([A-Z0-9]{6,15})/i);
            if (docMatch) documentNumber = docMatch[1];
        }

        // Fallback for dates
        const dateRegex = /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g;
        const allDates = cleanText.match(dateRegex) || [];

        if (!expiryDate) {
            const expiryMatch = cleanText.match(/(?:expiry|expires|valid until|exp)[\s:.]*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i);
            expiryDate = expiryMatch ? expiryMatch[1] : (allDates.length > 0 ? allDates[allDates.length - 1] : undefined);
        }

        // Fallback for names (very basic heuristic)
        if (!firstName || !surname) {
            const nameMatch = cleanText.match(/(?:surname|family name)[\s:.]*([A-Za-z]+)/i);
            if (nameMatch) surname = nameMatch[1];

            const givenMatch = cleanText.match(/(?:given|first|forename)[\s:.]*([A-Za-z]+)/i);
            if (givenMatch) firstName = givenMatch[1];
        }

        // Use rendered preview from backend if available (for PDFs)
        // FORCE using the uploaded image for preview if not PDF to avoid generic icons unless backend explicitly sent a preview
        const finalImageUrl = (mimeType === 'application/pdf' && data.preview_image) ? data.preview_image : `data:${mimeType};base64,${base64Image}`;

        // Specialized fields from targeted analysis
        const specialized = data.specialized_fields || {};
        const mergedMetadata = { ...metadata, ...(specialized.metadata || {}) };

        const insuranceDisplay =
            type === DocType.INSURANCE
                ? mergedMetadata.productName || mergedMetadata.insurer || mergedMetadata.provider || titleCaseWords(mergedMetadata.insuranceType)
                : undefined;

        // Generate Summary
        const summary =
            type === DocType.INSURANCE
                ? [
                    insuranceDisplay,
                    mergedMetadata.policyStatus ? `Status: ${titleCaseWords(mergedMetadata.policyStatus)}` : undefined,
                    mergedMetadata.premiumAmount ? `${mergedMetadata.premiumAmount}${mergedMetadata.premiumFrequency ? ` / ${mergedMetadata.premiumFrequency}` : ''}` : undefined,
                ].filter(Boolean).join(' | ') || `Scanned ${type}`
                : `${type} - ${firstName || surname || metadata.provider || ''}`.trim() || `Scanned ${type}`;

        return {
            title: insuranceDisplay || specialized.title || `${type} Scan`,
            type,
            firstName: specialized.firstName || firstName,
            surname: specialized.surname || surname,
            documentNumber: specialized.documentNumber || documentNumber,
            dateOfBirth,
            issueDate: specialized.issueDate || issueDate,
            expiryDate: specialized.expiryDate || expiryDate,
            countryOfIssue: specialized.countryOfIssue || countryOfIssue,
            nationality: specialized.nationality || nationality,
            sex: specialized.sex || sex,
            placeOfBirth: specialized.placeOfBirth || placeOfBirth,
            extractedText: cleanText,
            summary,
            imageUrl: finalImageUrl,
            metadata: mergedMetadata
        };

    } catch (error) {
        console.error("Local Backend OCR Failed:", error);
        if (error instanceof Error) {
            if (/Failed to fetch|NetworkError/i.test(error.message)) {
                throw new Error(BACKEND_UNAVAILABLE_MESSAGE);
            }
            throw error;
        }

        throw new Error("Document scanning failed. Please try again.");
    }
};

/**
 * Generates a UK Will based on user input using a transparent template.
 */
export const generateWill = async (details: any): Promise<string> => {
    await new Promise(resolve => setTimeout(resolve, 500));

    const dateStr = details.willDate ? new Date(details.willDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : "[DATE]";

    return `
# LAST WILL AND TESTAMENT

**THIS IS THE LAST WILL AND TESTAMENT** of me, **${details.fullName}**, of **${details.address}**.

1. **Recital**
   I HEREBY REVOKE all former Wills and testamentary dispositions made by me and declare this to be my last Will and Testament.

2. **Appointment of Executors**
   I APPOINT **${details.executors}** of **${details.executorAddress}** to be the Executor(s) and Trustee(s) of this my Will.

3. **Specific Gifts**
   I GIVE the following specific gifts absolutely free of tax and costs of transfer:
   ${details.specificGifts ? details.specificGifts : "None"}

4. **Residuary Estate**
   SUBJECT to the payment of my debts, funeral and testamentary expenses, I GIVE the residue of my estate (my "Residuary Estate") to:
   **${details.beneficiaries}**

5. **Funeral Wishes**
   I express the following wishes regarding my funeral arrangements (but this is not binding on my Executors):
   ${details.funeralWishes ? details.funeralWishes : "No specific wishes expressed."}

6. **Attestation**
   IN WITNESS WHEREOF I have hereunto set my hand this **${dateStr}**.

---

(Signature section will be generated in the PDF)
`;
};
