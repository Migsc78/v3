// API / Server Action for UK Legal Will Generator
// Returns will document as plain text or HTML for PDF conversion

import type { WillInstructionSet } from './willTypes';
import { WillInstructionSetSchema } from './willSchemas';
import { generateWill, WillGenerationResult } from './willGenerator';

export interface WillApiResponse {
    success: boolean;
    data?: {
        willDocument: string;
        willDocumentHTML: string;
        signingInstructions: string;
        signingInstructionsHTML: string;
    };
    error?: {
        code: string;
        message: string;
        details?: string[];
    };
}

/**
 * Server action / API endpoint to generate a will
 * Validates input with Zod schema, runs business validation, generates documents
 */
export async function generateWillAction(input: unknown): Promise<WillApiResponse> {
    // 1. Validate with Zod schema
    const parseResult = WillInstructionSetSchema.safeParse(input);

    if (!parseResult.success) {
        const zodErrors = parseResult.error.issues.map(e => `${e.path.join('.')}: ${e.message}`);
        return {
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Invalid input data',
                details: zodErrors,
            },
        };
    }

    const data = parseResult.data as WillInstructionSet;

    // 2. Run business validation and generate will
    const result = generateWill(data);

    // 3. Handle complexity case
    if (result.isComplex) {
        return {
            success: false,
            error: {
                code: 'COMPLEXITY_ERROR',
                message: 'Your situation is too complex for this online will service.',
                details: result.complexityReasons,
            },
        };
    }

    // 4. Handle validation errors
    if (!result.success) {
        return {
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Will validation failed',
                details: result.errors,
            },
        };
    }

    // 5. Return generated documents
    return {
        success: true,
        data: {
            willDocument: result.willDocument!,
            willDocumentHTML: result.willDocumentHTML!,
            signingInstructions: result.signingInstructions!,
            signingInstructionsHTML: result.signingInstructionsHTML!,
        },
    };
}

/**
 * Get will document as plain text
 */
export async function getWillAsText(input: unknown): Promise<string | null> {
    const response = await generateWillAction(input);
    return response.success ? response.data!.willDocument : null;
}

/**
 * Get will document as HTML
 */
export async function getWillAsHTML(input: unknown): Promise<string | null> {
    const response = await generateWillAction(input);
    return response.success ? response.data!.willDocumentHTML : null;
}

/**
 * Get signing instructions as plain text
 */
export async function getSigningInstructionsAsText(input: unknown): Promise<string | null> {
    const response = await generateWillAction(input);
    return response.success ? response.data!.signingInstructions : null;
}

/**
 * Get signing instructions as HTML
 */
export async function getSigningInstructionsAsHTML(input: unknown): Promise<string | null> {
    const response = await generateWillAction(input);
    return response.success ? response.data!.signingInstructionsHTML : null;
}
