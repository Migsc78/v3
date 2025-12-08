import { GoogleGenAI, Type } from "@google/genai";
import { DocumentData, DocType } from "../types";

// Initialize the client securely
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Extracts structured data from a document image.
 */
export const extractDocumentData = async (base64Image: string, mimeType: string): Promise<Partial<DocumentData>> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType,
              data: base64Image
            }
          },
          {
            text: "Analyze this document image. Identify the type of document. Extract the title (or name holder), document number, expiry date (YYYY-MM-DD format if present), and a brief summary of what this document covers. Also extract all visible text for search indexing."
          }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "The name of the document or the primary holder's name" },
            type: { type: Type.STRING, description: "One of: Passport, ID Card, Insurance Policy, Vehicle Logbook, Financial, Other" },
            expiryDate: { type: Type.STRING, description: "YYYY-MM-DD format, or null if not applicable" },
            summary: { type: Type.STRING, description: "A 1-2 sentence summary of the document content" },
            extractedText: { type: Type.STRING, description: "Full text content extracted from the image" }
          },
          required: ["title", "type", "summary", "extractedText"]
        }
      }
    });

    if (response.text) {
      const data = JSON.parse(response.text);
      
      // Map string type to Enum if possible, else default to OTHER
      let docType = DocType.OTHER;
      const typeStr = data.type?.toLowerCase() || '';
      if (typeStr.includes('passport')) docType = DocType.PASSPORT;
      else if (typeStr.includes('id') || typeStr.includes('license')) docType = DocType.ID_CARD;
      else if (typeStr.includes('insurance') || typeStr.includes('policy')) docType = DocType.INSURANCE;
      else if (typeStr.includes('vehicle') || typeStr.includes('logbook') || typeStr.includes('car')) docType = DocType.VEHICLE;
      else if (typeStr.includes('will')) docType = DocType.WILL;
      else if (typeStr.includes('financial') || typeStr.includes('bank')) docType = DocType.FINANCIAL;

      return {
        title: data.title || "Untitled Document",
        type: docType,
        expiryDate: data.expiryDate,
        summary: data.summary,
        extractedText: data.extractedText
      };
    }
    throw new Error("No response text from Gemini");
  } catch (error) {
    console.error("OCR Extraction failed:", error);
    throw error;
  }
};

/**
 * Generates a UK Will based on user input.
 */
export const generateWill = async (details: any): Promise<string> => {
  const dateStr = details.willDate ? new Date(details.willDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : "[DATE]";
  
  const prompt = `
    Act as a legal expert specialized in UK Estate Law.
    Draft a formal "Last Will and Testament" for a resident of the United Kingdom based on the following details.
    
    Testator Name: ${details.fullName}
    Address: ${details.address}
    Date of Signing: ${dateStr}
    Executors: ${details.executors} residing at ${details.executorAddress}
    Beneficiaries: ${details.beneficiaries}
    Specific Gifts: ${details.specificGifts}
    Funeral Wishes: ${details.funeralWishes}

    Instructions:
    1. Produce the output in clean Markdown format.
    2. Include standard UK legal clauses for revocation of former wills, appointment of executors, and attestation.
    3. Ensure the "Appointment of Executors" clause explicitly states the executor's name AND address provided above.
    4. Ensure the "In Witness Whereof" clause uses the specific date provided above: "${dateStr}".
    5. IMPORTANT: Do NOT include a signature lines section (e.g. ________ or .........) at the end of the text. The signature section will be added programmatically by the application layout.
    6. Ensure it looks professional and legal.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "Failed to generate will.";
  } catch (error) {
    console.error("Will generation failed:", error);
    throw error;
  }
};