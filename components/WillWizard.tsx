import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import { ShieldCheck, AlertTriangle, FileText, Users, Home, Gift, Heart, CheckCircle } from './Icons';
import {
    WillInstructionSet,
    Executor,
    Guardian,
    SpecificGift,
    ResidueShare,
    WitnessPlan,
    BeneficiaryRef,
    MARITAL_STATUS_OPTIONS,
    GIFT_TYPE_OPTIONS,
    createEmptyWillInstructionSet,
    generateGiftId,
    validateStep,
    isComplex,
    getComplexityReasons,
    generateWill,
    checkCapacityWarnings,
} from '../will';

// Step definitions
const STEPS = [
    { id: 1, title: 'Eligibility', icon: ShieldCheck, desc: 'Confirm you can make a will' },
    { id: 2, title: 'Complexity Check', icon: AlertTriangle, desc: 'Check if your situation is suitable' },
    { id: 3, title: 'Your Details', icon: Home, desc: 'Your personal information' },
    { id: 4, title: 'Executors', icon: Users, desc: 'Who will administer your will' },
    { id: 5, title: 'Guardians', icon: Users, desc: 'Guardians for minor children' },
    { id: 6, title: 'Specific Gifts', icon: Gift, desc: 'Individual items or sums' },
    { id: 7, title: 'Residue', icon: Gift, desc: 'Who gets the remainder' },
    { id: 8, title: 'Funeral Wishes', icon: Heart, desc: 'Your preferences (non-binding)' },
    { id: 9, title: 'Capacity', icon: ShieldCheck, desc: 'Mental capacity check' },
    { id: 10, title: 'Witnesses', icon: Users, desc: 'Plan your signing' },
    { id: 11, title: 'Acknowledgements', icon: CheckCircle, desc: 'Final confirmations' },
    { id: 12, title: 'Generate', icon: FileText, desc: 'Create your will' },
];

// Reusable form components
const FormSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="mb-6">
        <h4 className="text-sm font-medium text-slate-300 mb-3 uppercase tracking-wide">{title}</h4>
        {children}
    </div>
);

const TextInput: React.FC<{
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    required?: boolean;
}> = ({ label, value, onChange, placeholder, required }) => (
    <div className="mb-4">
        <label className="block text-sm font-medium text-slate-300 mb-1">
            {label} {required && <span className="text-red-400">*</span>}
        </label>
        <input
            type="text"
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
    </div>
);

const TextArea: React.FC<{
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    rows?: number;
}> = ({ label, value, onChange, placeholder, rows = 3 }) => (
    <div className="mb-4">
        <label className="block text-sm font-medium text-slate-300 mb-1">{label}</label>
        <textarea
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            rows={rows}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
    </div>
);

const Checkbox: React.FC<{
    label: string;
    checked: boolean;
    onChange: (v: boolean) => void;
    description?: string;
}> = ({ label, checked, onChange, description }) => (
    <label className="flex items-start gap-3 p-3 rounded-lg hover:bg-slate-800/50 cursor-pointer mb-2">
        <input
            type="checkbox"
            checked={checked}
            onChange={e => onChange(e.target.checked)}
            className="mt-1 w-5 h-5 rounded border-slate-600 bg-slate-900 text-blue-500 focus:ring-blue-500"
        />
        <div>
            <span className="text-white font-medium">{label}</span>
            {description && <p className="text-sm text-slate-400 mt-1">{description}</p>}
        </div>
    </label>
);

const Select: React.FC<{
    label: string;
    value: string;
    onChange: (v: string) => void;
    options: readonly { value: string; label: string }[];
    required?: boolean;
}> = ({ label, value, onChange, options, required }) => (
    <div className="mb-4">
        <label className="block text-sm font-medium text-slate-300 mb-1">
            {label} {required && <span className="text-red-400">*</span>}
        </label>
        <select
            value={value}
            onChange={e => onChange(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500"
        >
            <option value="">Select...</option>
            {options.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
        </select>
    </div>
);

// Address fields component
const AddressFields: React.FC<{
    prefix: string;
    data: { addressLine1: string; addressLine2?: string; townCity: string; county?: string; postcode: string };
    onChange: (field: string, value: string) => void;
}> = ({ prefix, data, onChange }) => {
    const [postcodeSearch, setPostcodeSearch] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const lookupPostcode = async () => {
        if (!postcodeSearch) return;
        setIsLoading(true);
        setError(null);
        try {
            const response = await fetch(`https://api.postcodes.io/postcodes/${postcodeSearch.trim()}`);
            const result = await response.json();
            if (response.ok && result.status === 200) {
                const { admin_district, admin_county, admin_ward, region } = result.result;
                onChange('townCity', admin_district || admin_ward || '');
                onChange('county', admin_county || region || '');
                onChange('postcode', result.result.postcode);
                setError(null);
            } else {
                throw new Error(result.error || 'Could not find details for this postcode.');
            }
        } catch (err: any) {
            setError(err.message || 'An error occurred during lookup.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="space-y-4">
            {/* Quick Lookup */}
            <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700 mb-4">
                <label className="block text-sm font-medium text-slate-300 mb-2">Quick Lookup (Optional)</label>
                <div className="flex gap-2">
                    <input
                        type="text"
                        placeholder="Search Postcode..."
                        value={postcodeSearch}
                        onChange={(e) => setPostcodeSearch(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                lookupPostcode();
                            }
                        }}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <button
                        type="button"
                        onClick={(e) => {
                            e.preventDefault();
                            lookupPostcode();
                        }}
                        disabled={isLoading || !postcodeSearch}
                        className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium transition-colors"
                    >
                        {isLoading ? '...' : 'Find'}
                    </button>
                </div>
                {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
                <p className="text-slate-400 text-xs mt-2">Finds City and County automatically. You will need to type your street address.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                    <TextInput label="Address Line 1" value={data.addressLine1} onChange={v => onChange('addressLine1', v)} required />
                </div>
                <div className="md:col-span-2">
                    <TextInput label="Address Line 2" value={data.addressLine2 || ''} onChange={v => onChange('addressLine2', v)} />
                </div>
                <TextInput label="Town/City" value={data.townCity} onChange={v => onChange('townCity', v)} required />
                <TextInput label="County" value={data.county || ''} onChange={v => onChange('county', v)} />
                <TextInput label="Postcode" value={data.postcode} onChange={v => onChange('postcode', v)} required placeholder="e.g. SW1A 1AA" />
            </div>
        </div>
    );
};

// Error display
const ErrorList: React.FC<{ errors: string[] }> = ({ errors }) => {
    if (errors.length === 0) return null;
    return (
        <div className="bg-red-900/30 border border-red-500/50 rounded-lg p-4 mb-4">
            <h4 className="text-red-400 font-medium mb-2">Please fix the following:</h4>
            <ul className="list-disc list-inside text-red-300 text-sm space-y-1">
                {errors.map((err, i) => <li key={i}>{err}</li>)}
            </ul>
        </div>
    );
};

// Warning display
const WarningList: React.FC<{ warnings: string[] }> = ({ warnings }) => {
    if (warnings.length === 0) return null;
    return (
        <div className="bg-amber-900/30 border border-amber-500/50 rounded-lg p-4 mb-4">
            <h4 className="text-amber-400 font-medium mb-2">Considerations:</h4>
            <ul className="list-disc list-inside text-amber-300 text-sm space-y-1">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
        </div>
    );
};

// Solicitor referral screen
const SolicitorReferral: React.FC<{ reasons: string[]; onBack: () => void }> = ({ reasons, onBack }) => (
    <div className="text-center py-12">
        <div className="w-20 h-20 mx-auto mb-6 bg-amber-500/20 rounded-full flex items-center justify-center">
            <AlertTriangle className="w-10 h-10 text-amber-400" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-4">Please See a Solicitor</h3>
        <p className="text-slate-300 mb-6 max-w-md mx-auto">
            Your situation is too complex for this online will service. We recommend seeking professional legal advice.
        </p>
        <div className="bg-slate-800 rounded-lg p-6 mb-8 max-w-md mx-auto text-left">
            <h4 className="text-sm font-medium text-slate-400 mb-3">REASONS:</h4>
            <ul className="space-y-2">
                {reasons.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-slate-300">
                        <span className="text-amber-400 mt-1">•</span>
                        {r}
                    </li>
                ))}
            </ul>
        </div>
        <button onClick={onBack} className="px-6 py-2 text-slate-400 hover:text-white transition">
            ← Go Back
        </button>
    </div>
);

// Empty beneficiary ref
const emptyBeneficiary = (): BeneficiaryRef => ({
    type: 'person',
    fullName: '',
});

import { DocumentData, DocType } from '../types';

interface WillWizardProps {
    onSaveWill?: (doc: DocumentData) => void;
}

// Main WillWizard component
const WillWizard: React.FC<WillWizardProps> = ({ onSaveWill }) => {
    const [step, setStep] = useState(1);
    const [data, setData] = useState<WillInstructionSet>(createEmptyWillInstructionSet());
    const [errors, setErrors] = useState<string[]>([]);
    const [showSolicitorReferral, setShowSolicitorReferral] = useState(false);
    const [generatedWill, setGeneratedWill] = useState<string | null>(null);
    const [signingInstructions, setSigningInstructions] = useState<string | null>(null);
    const [fingerprint, setFingerprint] = useState<string | null>(null);
    const [isSaved, setIsSaved] = useState(false);

    // Update nested data
    const updateData = <K extends keyof WillInstructionSet>(
        section: K,
        updates: Partial<WillInstructionSet[K]>
    ) => {
        setData(prev => ({
            ...prev,
            [section]: { ...(prev[section] as any), ...(updates as any) },
        }));
    };

    // Validate and proceed
    const handleNext = () => {
        // Check complexity at step 2
        if (step === 2 && isComplex(data.complexityTriage)) {
            setShowSolicitorReferral(true);
            return;
        }

        const result = validateStep(step, data);
        if (!result.valid) {
            setErrors(result.errors);
            return;
        }
        setErrors([]);
        setStep(s => Math.min(s + 1, 12));
    };

    const handleBack = () => {
        setErrors([]);
        setShowSolicitorReferral(false);
        setStep(s => Math.max(s - 1, 1));
    };

    // Generate will
    const handleGenerate = () => {
        const result = generateWill(data);
        if (!result.success) {
            setErrors(result.errors || ['Failed to generate will']);
            return;
        }
        setGeneratedWill(result.willDocument!);
        setSigningInstructions(result.signingInstructions!);
        setFingerprint(result.fingerprint!);
        setErrors([]);
    };

    // Save will to vault
    const handleSaveToVault = () => {
        if (!generatedWill || !onSaveWill) return;

        // Generate a simple SVG preview image mimicking a document
        const previewSvg = `
            <svg width="200" height="280" viewBox="0 0 200 280" xmlns="http://www.w3.org/2000/svg">
                <rect width="200" height="280" fill="white"/>
                <text x="20" y="40" font-family="serif" font-size="16" font-weight="bold" fill="black">Last Will</text>
                <text x="20" y="60" font-family="serif" font-size="16" font-weight="bold" fill="black">& Testament</text>
                <line x1="20" y1="70" x2="180" y2="70" stroke="black" stroke-width="1"/>
                <text x="20" y="90" font-family="sans-serif" font-size="10" fill="gray">Prepared for:</text>
                <text x="20" y="105" font-family="serif" font-size="12" fill="black">${data.testator.fullName}</text>
                <rect x="20" y="120" width="160" height="2" fill="#eee"/>
                <rect x="20" y="130" width="140" height="2" fill="#eee"/>
                <rect x="20" y="140" width="150" height="2" fill="#eee"/>
                <rect x="20" y="150" width="130" height="2" fill="#eee"/>
                <text x="20" y="250" font-family="sans-serif" font-size="8" fill="gray">${new Date().toLocaleDateString()}</text>
            </svg>
        `;
        const previewUrl = `data:image/svg+xml;base64,${btoa(previewSvg)}`;

        // Map complex data to flat strings for display in Vault
        const executorNames = data.executors.map(e => e.fullName).join(', ');
        const beneficiaryNames = data.residue.primaryBeneficiaries.map(b => b.beneficiary.fullName).join(', ');

        const newDoc: DocumentData = {
            id: `will_${Date.now()}`,
            title: `Will & Testament - ${data.testator.fullName}`,
            type: DocType.WILL,
            firstName: data.testator.fullName.split(' ')[0],
            surname: data.testator.fullName.split(' ').slice(1).join(' '),
            extractedText: generatedWill,
            summary: `Automated UK Legal Will for ${data.testator.fullName}. Prepared on ${new Date().toLocaleDateString()}.`,
            imageUrl: previewUrl,
            createdAt: Date.now(),
            isSigned: false,
            metadata: {
                willInstructions: data,
                isWillGenerator: true,
                executor: executorNames,
                beneficiaries: beneficiaryNames, // Populate explicitly for Vault UI
                storageLocation: 'Digital Vault (Draft)'
            }
        };

        onSaveWill(newDoc);
        setIsSaved(true);
    };

    // PDF download
    const downloadPDF = (content: string, filename: string) => {
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        const margin = 20;
        const maxLineWidth = pageWidth - margin * 2;
        let y = 20;

        doc.setFont('times', 'normal');
        doc.setFontSize(12);

        const lines = content.split('\n');
        for (const line of lines) {
            const text = line.replace(/[""]/g, '"').replace(/['']/g, "'").replace(/—/g, '-');
            if (!text.trim()) {
                y += 5;
                continue;
            }

            if (text.match(/^\d+\.\s+[A-Z]/)) {
                doc.setFont('times', 'bold');
                doc.setFontSize(14);
                y += 5;
            } else if (text.startsWith('THIS IS THE LAST WILL')) {
                doc.setFont('times', 'bold');
                doc.setFontSize(16);
            } else {
                doc.setFont('times', 'normal');
                doc.setFontSize(12);
            }

            const splitText = doc.splitTextToSize(text, maxLineWidth);
            const textHeight = splitText.length * 6;

            if (y + textHeight > doc.internal.pageSize.getHeight() - margin) {
                doc.addPage();
                y = 20;
            }

            doc.text(splitText, margin, y);
            y += textHeight + 3;
        }

        doc.save(filename);
    };

    // Add executor
    const addExecutor = (isReserve: boolean = false) => {
        const newExecutor: Executor = {
            fullName: '',
            addressLine1: '',
            townCity: '',
            postcode: '',
            isProfessionalExecutor: false,
            ageKnownOver18: true,
            isReserveExecutor: isReserve,
        };
        setData(prev => ({ ...prev, executors: [...prev.executors, newExecutor] }));
    };

    const updateExecutor = (index: number, updates: Partial<Executor>) => {
        setData(prev => ({
            ...prev,
            executors: prev.executors.map((e, i) => i === index ? { ...e, ...updates } : e),
        }));
    };

    const removeExecutor = (index: number) => {
        setData(prev => ({ ...prev, executors: prev.executors.filter((_, i) => i !== index) }));
    };

    // Add guardian
    const addGuardian = () => {
        const newGuardian: Guardian = {
            fullName: '',
            addressLine1: '',
            townCity: '',
            postcode: '',
        };
        setData(prev => ({
            ...prev,
            guardians: { ...prev.guardians, guardians: [...prev.guardians.guardians, newGuardian] },
        }));
    };

    const updateGuardian = (index: number, updates: Partial<Guardian>) => {
        setData(prev => ({
            ...prev,
            guardians: {
                ...prev.guardians,
                guardians: prev.guardians.guardians.map((g, i) => i === index ? { ...g, ...updates } : g),
            },
        }));
    };

    const removeGuardian = (index: number) => {
        setData(prev => ({
            ...prev,
            guardians: { ...prev.guardians, guardians: prev.guardians.guardians.filter((_, i) => i !== index) },
        }));
    };

    // Add specific gift
    const addSpecificGift = () => {
        const newGift: SpecificGift = {
            id: generateGiftId(),
            type: 'specific_item',
            description: '',
            beneficiary: emptyBeneficiary(),
        };
        setData(prev => ({
            ...prev,
            gifts: { ...prev.gifts, specificGifts: [...prev.gifts.specificGifts, newGift] },
        }));
    };

    const updateSpecificGift = (index: number, updates: Partial<SpecificGift>) => {
        setData(prev => ({
            ...prev,
            gifts: {
                ...prev.gifts,
                specificGifts: prev.gifts.specificGifts.map((g, i) => i === index ? { ...g, ...updates } : g),
            },
        }));
    };

    const removeSpecificGift = (index: number) => {
        setData(prev => ({
            ...prev,
            gifts: { ...prev.gifts, specificGifts: prev.gifts.specificGifts.filter((_, i) => i !== index) },
        }));
    };

    // Add residue beneficiary
    const addResidueBeneficiary = (isPrimary: boolean = true) => {
        const newShare: ResidueShare = {
            beneficiary: emptyBeneficiary(),
            percentage: 0,
        };
        setData(prev => ({
            ...prev,
            residue: {
                ...prev.residue,
                [isPrimary ? 'primaryBeneficiaries' : 'fallbackBeneficiaries']: [
                    ...prev.residue[isPrimary ? 'primaryBeneficiaries' : 'fallbackBeneficiaries'],
                    newShare,
                ],
            },
        }));
    };

    const updateResidueBeneficiary = (index: number, isPrimary: boolean, updates: Partial<ResidueShare>) => {
        const key = isPrimary ? 'primaryBeneficiaries' : 'fallbackBeneficiaries';
        setData(prev => ({
            ...prev,
            residue: {
                ...prev.residue,
                [key]: prev.residue[key].map((s, i) => i === index ? { ...s, ...updates } : s),
            },
        }));
    };

    const removeResidueBeneficiary = (index: number, isPrimary: boolean) => {
        const key = isPrimary ? 'primaryBeneficiaries' : 'fallbackBeneficiaries';
        setData(prev => ({
            ...prev,
            residue: { ...prev.residue, [key]: prev.residue[key].filter((_, i) => i !== index) },
        }));
    };

    // Add witness
    const addWitness = () => {
        if (data.executionPlan.witnesses.length >= 2) return;
        const newWitness: WitnessPlan = {
            fullName: '',
            ageKnownOver18: true,
            isBeneficiaryOrSpouseOfBeneficiary: false,
        };
        setData(prev => ({
            ...prev,
            executionPlan: { ...prev.executionPlan, witnesses: [...prev.executionPlan.witnesses, newWitness] },
        }));
    };

    const updateWitness = (index: number, updates: Partial<WitnessPlan>) => {
        setData(prev => ({
            ...prev,
            executionPlan: {
                ...prev.executionPlan,
                witnesses: prev.executionPlan.witnesses.map((w, i) => i === index ? { ...w, ...updates } : w),
            },
        }));
    };

    // Render generated will
    if (generatedWill) {
        return (
            <div className="max-w-4xl mx-auto h-full flex flex-col animate-in fade-in duration-500">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                            <ShieldCheck className="text-emerald-500" />
                            Your Legal Will
                        </h2>
                        {fingerprint && (
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-mono">
                                    PoI Fingerprint: {fingerprint}
                                </span>
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <button onClick={() => setGeneratedWill(null)} className="px-4 py-2 text-slate-400 hover:text-white transition">
                            Edit Details
                        </button>
                        <button
                            onClick={() => downloadPDF(generatedWill, 'LifeVault_Will.pdf')}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium flex items-center gap-2 shadow-lg shadow-emerald-900/20"
                        >
                            <FileText className="w-4 h-4" />
                            Download Will PDF
                        </button>
                        <button
                            onClick={() => downloadPDF(signingInstructions!, 'LifeVault_Signing_Instructions.pdf')}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium flex items-center gap-2 shadow-lg shadow-blue-900/20"
                        >
                            <FileText className="w-4 h-4" />
                            Signing Instructions
                        </button>
                    </div>
                </div>

                <div className="flex flex-col lg:flex-row gap-6 flex-1 overflow-hidden">
                    <div className="bg-white text-slate-900 p-8 md:p-12 rounded-xl shadow-2xl overflow-y-auto flex-1 font-serif">
                        <pre className="whitespace-pre-wrap font-serif text-sm leading-relaxed">{generatedWill}</pre>
                    </div>

                    <div className="lg:w-80 space-y-4">
                        <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 shadow-xl">
                            <h3 className="text-lg font-bold text-white mb-2">Vault Preservation</h3>
                            <p className="text-sm text-slate-400 mb-6">
                                Save this draft to your secure vault. You can upload a signed scan later to replace it.
                            </p>

                            <button
                                onClick={handleSaveToVault}
                                disabled={isSaved}
                                className={`w-full py-4 rounded-xl font-bold text-lg transition flex items-center justify-center gap-3 ${isSaved
                                    ? 'bg-slate-700 text-slate-400 cursor-not-allowed border border-slate-600'
                                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-xl shadow-blue-900/20'
                                    }`}
                            >
                                {isSaved ? (
                                    <>
                                        <CheckCircle className="w-6 h-6" />
                                        Saved to Vault
                                    </>
                                ) : (
                                    <>
                                        <ShieldCheck className="w-6 h-6" />
                                        Save to Vault
                                    </>
                                )}
                            </button>

                            {isSaved && (
                                <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-emerald-400 text-xs text-center animate-in zoom-in-95 duration-300">
                                    ✓ Added to Digital Vault
                                </div>
                            )}
                        </div>

                        <div className="bg-indigo-900/20 border border-indigo-500/20 rounded-xl p-6">
                            <h4 className="text-sm font-bold text-indigo-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                                <ShieldCheck className="w-4 h-4" />
                                World-Class Integrity
                            </h4>
                            <ul className="space-y-3 text-xs text-slate-400">
                                <li className="flex gap-2">
                                    <span className="text-emerald-500">✓</span>
                                    <span>SHA-256 Digital Fingerprint generated.</span>
                                </li>
                                <li className="flex gap-2">
                                    <span className="text-emerald-500">✓</span>
                                    <span>Proof of Intent (PoI) hash embedded.</span>
                                </li>
                                <li className="flex gap-2">
                                    <span className="text-emerald-500">✓</span>
                                    <span>Ready for DMS auto-release.</span>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // Show solicitor referral
    if (showSolicitorReferral) {
        return (
            <div className="max-w-2xl mx-auto mt-10">
                <SolicitorReferral reasons={getComplexityReasons(data.complexityTriage)} onBack={handleBack} />
            </div>
        );
    }

    // Render step content
    const renderStepContent = () => {
        switch (step) {
            case 1: // Eligibility
                return (
                    <div className="space-y-4">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-6">
                            <p className="text-blue-200 text-sm">
                                To make a valid will in England & Wales, you must meet these requirements:
                            </p>
                        </div>
                        <Checkbox
                            label="I am 18 years of age or older"
                            checked={data.eligibility.over18}
                            onChange={v => updateData('eligibility', { over18: v })}
                        />
                        <Checkbox
                            label="I am making this will voluntarily, without pressure from anyone"
                            checked={data.eligibility.actsVoluntarily}
                            onChange={v => updateData('eligibility', { actsVoluntarily: v })}
                        />
                        <Checkbox
                            label="I understand what a will is and its effect"
                            checked={data.eligibility.understandsWillConcept}
                            onChange={v => updateData('eligibility', { understandsWillConcept: v })}
                            description="A will determines who inherits your assets after you die"
                        />
                        <Checkbox
                            label="I am making this will under the law of England & Wales"
                            checked={data.eligibility.jurisdictionConfirmed}
                            onChange={v => updateData('eligibility', { jurisdictionConfirmed: v })}
                        />
                    </div>
                );

            case 2: // Complexity triage
                return (
                    <div className="space-y-4">
                        <div className="bg-amber-900/20 border border-amber-500/30 rounded-lg p-4 mb-6">
                            <p className="text-amber-200 text-sm">
                                If any of the following apply to you, we recommend seeking professional legal advice:
                            </p>
                        </div>
                        <Checkbox
                            label="I own property outside the UK"
                            checked={data.complexityTriage.foreignRealEstate}
                            onChange={v => updateData('complexityTriage', { foreignRealEstate: v })}
                        />
                        <Checkbox
                            label="My estate involves multiple jurisdictions"
                            checked={data.complexityTriage.multipleJurisdictions}
                            onChange={v => updateData('complexityTriage', { multipleJurisdictions: v })}
                        />
                        <Checkbox
                            label="I have business interests needing special provisions"
                            checked={data.complexityTriage.businessInterests}
                            onChange={v => updateData('complexityTriage', { businessInterests: v })}
                        />
                        <Checkbox
                            label="I need to set up trusts"
                            checked={data.complexityTriage.trustsRequired}
                            onChange={v => updateData('complexityTriage', { trustsRequired: v })}
                        />
                        <Checkbox
                            label="I have disabled or vulnerable beneficiaries"
                            checked={data.complexityTriage.disabledOrVulnerableBeneficiaries}
                            onChange={v => updateData('complexityTriage', { disabledOrVulnerableBeneficiaries: v })}
                        />
                        <Checkbox
                            label="There is a disputed family situation"
                            checked={data.complexityTriage.disputedFamilySituation}
                            onChange={v => updateData('complexityTriage', { disputedFamilySituation: v })}
                        />
                        <Checkbox
                            label="I want tax planning advice"
                            checked={data.complexityTriage.wantsTaxPlanningAdvice}
                            onChange={v => updateData('complexityTriage', { wantsTaxPlanningAdvice: v })}
                        />
                    </div>
                );

            case 3: // Testator details
                return (
                    <div className="space-y-6">
                        <FormSection title="Personal Information">
                            <TextInput
                                label="Full Legal Name"
                                value={data.testator.fullName}
                                onChange={v => updateData('testator', { fullName: v })}
                                placeholder="e.g. John William Smith"
                                required
                            />
                            <Select
                                label="Marital Status"
                                value={data.testator.maritalStatus}
                                onChange={v => updateData('testator', { maritalStatus: v as any })}
                                options={MARITAL_STATUS_OPTIONS}
                                required
                            />
                            <Checkbox
                                label="I have children under 18"
                                checked={data.testator.hasChildrenUnder18}
                                onChange={v => {
                                    updateData('testator', { hasChildrenUnder18: v });
                                    updateData('guardians', { applicable: v });
                                }}
                            />
                        </FormSection>
                        <FormSection title="Your Address">
                            <AddressFields
                                prefix="testator"
                                data={data.testator}
                                onChange={(field, value) => updateData('testator', { [field]: value } as any)}
                            />
                        </FormSection>
                    </div>
                );

            case 4: // Executors
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                Executors are responsible for carrying out the instructions in your will. You need at least one.
                            </p>
                        </div>

                        {data.executors.map((executor, index) => (
                            <div key={index} className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                                <div className="flex justify-between items-center mb-4">
                                    <h4 className="font-medium text-white">
                                        {executor.isReserveExecutor ? 'Reserve Executor' : 'Executor'} {index + 1}
                                    </h4>
                                    <button onClick={() => removeExecutor(index)} className="text-red-400 hover:text-red-300 text-sm">
                                        Remove
                                    </button>
                                </div>
                                <TextInput
                                    label="Full Name"
                                    value={executor.fullName}
                                    onChange={v => updateExecutor(index, { fullName: v })}
                                    required
                                />
                                <TextInput
                                    label="Relationship (optional)"
                                    value={executor.relationship || ''}
                                    onChange={v => updateExecutor(index, { relationship: v })}
                                    placeholder="e.g. Brother, Friend, Solicitor"
                                />
                                <AddressFields
                                    prefix={`executor-${index}`}
                                    data={executor}
                                    onChange={(field, value) => updateExecutor(index, { [field]: value } as any)}
                                />
                                <Checkbox
                                    label="This is a professional executor (solicitor, etc.)"
                                    checked={executor.isProfessionalExecutor}
                                    onChange={v => updateExecutor(index, { isProfessionalExecutor: v })}
                                />
                            </div>
                        ))}

                        <div className="flex gap-3">
                            <button
                                onClick={() => addExecutor(false)}
                                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
                            >
                                + Add Executor
                            </button>
                            <button
                                onClick={() => addExecutor(true)}
                                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                            >
                                + Add Reserve Executor
                            </button>
                        </div>
                    </div>
                );

            case 5: // Guardians
                return (
                    <div className="space-y-6">
                        {data.testator.hasChildrenUnder18 ? (
                            <>
                                <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                                    <p className="text-blue-200 text-sm">
                                        Since you have children under 18, you can appoint guardians to care for them if you pass away.
                                    </p>
                                </div>

                                {data.guardians.guardians.map((guardian, index) => (
                                    <div key={index} className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                                        <div className="flex justify-between items-center mb-4">
                                            <h4 className="font-medium text-white">Guardian {index + 1}</h4>
                                            <button onClick={() => removeGuardian(index)} className="text-red-400 hover:text-red-300 text-sm">
                                                Remove
                                            </button>
                                        </div>
                                        <TextInput
                                            label="Full Name"
                                            value={guardian.fullName}
                                            onChange={v => updateGuardian(index, { fullName: v })}
                                            required
                                        />
                                        <TextInput
                                            label="Relationship"
                                            value={guardian.relationship || ''}
                                            onChange={v => updateGuardian(index, { relationship: v })}
                                            placeholder="e.g. Sister, Godparent"
                                        />
                                        <AddressFields
                                            prefix={`guardian-${index}`}
                                            data={guardian}
                                            onChange={(field, value) => updateGuardian(index, { [field]: value } as any)}
                                        />
                                    </div>
                                ))}

                                <button
                                    onClick={addGuardian}
                                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
                                >
                                    + Add Guardian
                                </button>

                                <TextArea
                                    label="Notes for Guardians (optional)"
                                    value={data.guardians.notesForGuardians || ''}
                                    onChange={v => updateData('guardians', { notesForGuardians: v })}
                                    placeholder="Any non-binding wishes about how you'd like your children raised..."
                                />
                            </>
                        ) : (
                            <div className="text-center py-8 text-slate-400">
                                <p>You indicated you don't have children under 18.</p>
                                <p className="text-sm mt-2">This section is not applicable.</p>
                            </div>
                        )}
                    </div>
                );

            case 6: // Specific gifts
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                Specific gifts are particular items or sums of money you want to leave to specific people or charities.
                            </p>
                        </div>

                        {data.gifts.specificGifts.map((gift, index) => (
                            <div key={gift.id} className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                                <div className="flex justify-between items-center mb-4">
                                    <h4 className="font-medium text-white">Gift {index + 1}</h4>
                                    <button onClick={() => removeSpecificGift(index)} className="text-red-400 hover:text-red-300 text-sm">
                                        Remove
                                    </button>
                                </div>
                                <Select
                                    label="Type of Gift"
                                    value={gift.type}
                                    onChange={v => updateSpecificGift(index, { type: v as any })}
                                    options={GIFT_TYPE_OPTIONS}
                                />
                                <TextArea
                                    label="Description"
                                    value={gift.description}
                                    onChange={v => updateSpecificGift(index, { description: v })}
                                    placeholder="e.g. My gold watch, £5,000 cash, My shares in XYZ Company"
                                    rows={2}
                                />
                                <TextInput
                                    label="Beneficiary Name"
                                    value={gift.beneficiary.fullName}
                                    onChange={v => updateSpecificGift(index, { beneficiary: { ...gift.beneficiary, fullName: v } })}
                                    required
                                />
                                <TextInput
                                    label="Relationship / Type"
                                    value={gift.beneficiary.relationship || ''}
                                    onChange={v => updateSpecificGift(index, { beneficiary: { ...gift.beneficiary, relationship: v } })}
                                    placeholder="e.g. Nephew, Charity"
                                />
                            </div>
                        ))}

                        <button
                            onClick={addSpecificGift}
                            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
                        >
                            + Add Specific Gift
                        </button>
                    </div>
                );

            case 7: // Residue
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                The residue is everything left in your estate after debts, expenses, and specific gifts. Shares must total 100%.
                            </p>
                        </div>

                        <Checkbox
                            label="I want to specify who receives the residue of my estate"
                            checked={data.residue.hasResidueGift}
                            onChange={v => updateData('residue', { hasResidueGift: v })}
                        />

                        {data.residue.hasResidueGift && (
                            <>
                                <FormSection title="Primary Beneficiaries">
                                    {data.residue.primaryBeneficiaries.map((share, index) => (
                                        <div key={index} className="bg-slate-800/50 rounded-lg p-4 border border-slate-700 mb-4">
                                            <div className="flex justify-between items-center mb-4">
                                                <h4 className="font-medium text-white">Beneficiary {index + 1}</h4>
                                                <button onClick={() => removeResidueBeneficiary(index, true)} className="text-red-400 hover:text-red-300 text-sm">
                                                    Remove
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                <div className="md:col-span-2">
                                                    <TextInput
                                                        label="Name"
                                                        value={share.beneficiary.fullName}
                                                        onChange={v => updateResidueBeneficiary(index, true, { beneficiary: { ...share.beneficiary, fullName: v } })}
                                                        required
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-sm font-medium text-slate-300 mb-1">Percentage *</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        value={share.percentage}
                                                        onChange={e => updateResidueBeneficiary(index, true, { percentage: parseInt(e.target.value) || 0 })}
                                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white"
                                                    />
                                                </div>
                                            </div>
                                            <TextInput
                                                label="Relationship"
                                                value={share.beneficiary.relationship || ''}
                                                onChange={v => updateResidueBeneficiary(index, true, { beneficiary: { ...share.beneficiary, relationship: v } })}
                                                placeholder="e.g. Spouse, Child"
                                            />
                                        </div>
                                    ))}
                                    <button
                                        onClick={() => addResidueBeneficiary(true)}
                                        className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
                                    >
                                        + Add Primary Beneficiary
                                    </button>
                                    <div className="mt-2 text-sm text-slate-400">
                                        Total: {data.residue.primaryBeneficiaries.reduce((sum, s) => sum + s.percentage, 0)}%
                                    </div>
                                </FormSection>

                                <FormSection title="Fallback Beneficiaries (Optional)">
                                    <p className="text-sm text-slate-400 mb-4">If none of the primary beneficiaries can inherit:</p>
                                    {data.residue.fallbackBeneficiaries.map((share, index) => (
                                        <div key={index} className="bg-slate-800/50 rounded-lg p-4 border border-slate-700 mb-4">
                                            <div className="flex justify-between items-center mb-4">
                                                <h4 className="font-medium text-white">Fallback {index + 1}</h4>
                                                <button onClick={() => removeResidueBeneficiary(index, false)} className="text-red-400 hover:text-red-300 text-sm">
                                                    Remove
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                <div className="md:col-span-2">
                                                    <TextInput
                                                        label="Name"
                                                        value={share.beneficiary.fullName}
                                                        onChange={v => updateResidueBeneficiary(index, false, { beneficiary: { ...share.beneficiary, fullName: v } })}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-sm font-medium text-slate-300 mb-1">Percentage</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max="100"
                                                        value={share.percentage}
                                                        onChange={e => updateResidueBeneficiary(index, false, { percentage: parseInt(e.target.value) || 0 })}
                                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    <button
                                        onClick={() => addResidueBeneficiary(false)}
                                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                                    >
                                        + Add Fallback Beneficiary
                                    </button>
                                </FormSection>
                            </>
                        )}
                    </div>
                );

            case 8: // Funeral wishes
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                Funeral wishes are not legally binding but can guide your family.
                            </p>
                        </div>

                        <Checkbox
                            label="I want to include funeral wishes in my will"
                            checked={data.funeral.includeFuneralWishes}
                            onChange={v => updateData('funeral', { includeFuneralWishes: v })}
                        />

                        {data.funeral.includeFuneralWishes && (
                            <>
                                <Select
                                    label="Cremation or Burial"
                                    value={data.funeral.cremationOrBurial || ''}
                                    onChange={v => updateData('funeral', { cremationOrBurial: v as any })}
                                    options={[
                                        { value: 'cremation', label: 'Cremation' },
                                        { value: 'burial', label: 'Burial' },
                                        { value: 'no_preference', label: 'No Preference' },
                                    ]}
                                />
                                <TextArea
                                    label="Organ Donation Wishes"
                                    value={data.funeral.organDonationNote || ''}
                                    onChange={v => updateData('funeral', { organDonationNote: v })}
                                    placeholder="e.g. I wish to donate my organs for transplant"
                                />
                                <TextArea
                                    label="Other Wishes"
                                    value={data.funeral.otherWishes || ''}
                                    onChange={v => updateData('funeral', { otherWishes: v })}
                                    placeholder="Any other preferences for your funeral service..."
                                />
                            </>
                        )}
                    </div>
                );

            case 9: // Capacity check
                const warnings = checkCapacityWarnings(data.capacityCheck);
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                These questions help ensure your will is valid. Answer honestly.
                            </p>
                        </div>

                        <Checkbox
                            label="I understand the effect of making this will"
                            checked={data.capacityCheck.understandsEffectOfWill}
                            onChange={v => updateData('capacityCheck', { understandsEffectOfWill: v })}
                        />
                        <Checkbox
                            label="I understand the nature and value of my estate"
                            checked={data.capacityCheck.understandsNatureOfEstate}
                            onChange={v => updateData('capacityCheck', { understandsNatureOfEstate: v })}
                        />
                        <Checkbox
                            label="I understand who might have a claim on my estate"
                            checked={data.capacityCheck.understandsPotentialClaimants}
                            onChange={v => updateData('capacityCheck', { understandsPotentialClaimants: v })}
                        />
                        <Checkbox
                            label="I have a serious diagnosis that affects my mental capacity"
                            checked={data.capacityCheck.seriousDiagnosisAffectingMind}
                            onChange={v => updateData('capacityCheck', { seriousDiagnosisAffectingMind: v })}
                        />
                        <Checkbox
                            label="I am being assisted by another person in making this will"
                            checked={data.capacityCheck.assistedByAnotherPerson}
                            onChange={v => updateData('capacityCheck', { assistedByAnotherPerson: v })}
                        />
                        {data.capacityCheck.assistedByAnotherPerson && (
                            <Checkbox
                                label="The person assisting me is a beneficiary"
                                checked={data.capacityCheck.assistantIsBeneficiary}
                                onChange={v => updateData('capacityCheck', { assistantIsBeneficiary: v })}
                            />
                        )}

                        <WarningList warnings={warnings} />
                    </div>
                );

            case 10: // Witnesses / Execution Plan
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                You need exactly 2 witnesses who are NOT beneficiaries (or spouses of beneficiaries).
                            </p>
                        </div>

                        <TextInput
                            label="Planned Signing Date (optional)"
                            value={data.executionPlan.plannedSignDate || ''}
                            onChange={v => updateData('executionPlan', { plannedSignDate: v })}
                            placeholder="e.g. 25 December 2024"
                        />

                        {data.executionPlan.witnesses.map((witness, index) => (
                            <div key={index} className="bg-slate-800/50 rounded-lg p-4 border border-slate-700">
                                <h4 className="font-medium text-white mb-4">Witness {index + 1}</h4>
                                <TextInput
                                    label="Full Name"
                                    value={witness.fullName}
                                    onChange={v => updateWitness(index, { fullName: v })}
                                    required
                                />
                                <TextInput
                                    label="Relationship (optional)"
                                    value={witness.relationship || ''}
                                    onChange={v => updateWitness(index, { relationship: v })}
                                    placeholder="e.g. Neighbour, Colleague"
                                />
                                <Checkbox
                                    label="This witness is 18 or over"
                                    checked={witness.ageKnownOver18}
                                    onChange={v => updateWitness(index, { ageKnownOver18: v })}
                                />
                                <Checkbox
                                    label="This witness is a beneficiary or spouse of a beneficiary"
                                    checked={witness.isBeneficiaryOrSpouseOfBeneficiary}
                                    onChange={v => updateWitness(index, { isBeneficiaryOrSpouseOfBeneficiary: v })}
                                />
                                {witness.isBeneficiaryOrSpouseOfBeneficiary && (
                                    <div className="bg-red-900/30 border border-red-500/50 rounded p-3 text-red-300 text-sm">
                                        ⚠️ This witness should not be a beneficiary - they may lose their inheritance!
                                    </div>
                                )}
                            </div>
                        ))}

                        {data.executionPlan.witnesses.length < 2 && (
                            <button
                                onClick={addWitness}
                                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg"
                            >
                                + Add Witness ({data.executionPlan.witnesses.length}/2)
                            </button>
                        )}
                    </div>
                );

            case 11: // Acknowledgements
                return (
                    <div className="space-y-6">
                        <div className="bg-blue-900/20 border border-blue-500/30 rounded-lg p-4 mb-4">
                            <p className="text-blue-200 text-sm">
                                Please confirm the following before generating your will:
                            </p>
                        </div>

                        <Checkbox
                            label="I have read the signing instructions"
                            checked={data.acknowledgements.readSigningInstructions}
                            onChange={v => updateData('acknowledgements', { readSigningInstructions: v })}
                        />
                        <Checkbox
                            label="I understand that two witnesses must be present when I sign"
                            checked={data.acknowledgements.understandNeedForTwoWitnesses}
                            onChange={v => updateData('acknowledgements', { understandNeedForTwoWitnesses: v })}
                        />
                        <Checkbox
                            label="I understand that witnesses (or their spouses) cannot be beneficiaries"
                            checked={data.acknowledgements.understandBeneficiaryWitnessRisk}
                            onChange={v => updateData('acknowledgements', { understandBeneficiaryWitnessRisk: v })}
                        />
                        <Checkbox
                            label="I understand this will revokes all my previous wills"
                            checked={data.acknowledgements.understandWillRevokesPrevious}
                            onChange={v => updateData('acknowledgements', { understandWillRevokesPrevious: v })}
                        />
                        <Checkbox
                            label="I confirm all information I have provided is true and accurate"
                            checked={data.acknowledgements.confirmInformationTrue}
                            onChange={v => updateData('acknowledgements', { confirmInformationTrue: v })}
                        />
                    </div>
                );

            case 12: // Generate
                return (
                    <div className="text-center py-8">
                        <div className="w-20 h-20 mx-auto mb-6 bg-emerald-500/20 rounded-full flex items-center justify-center">
                            <FileText className="w-10 h-10 text-emerald-400" />
                        </div>
                        <h3 className="text-2xl font-bold text-white mb-4">Ready to Generate Your Will</h3>
                        <p className="text-slate-300 mb-8 max-w-md mx-auto">
                            Click below to create your legally-formatted will document and signing instructions.
                        </p>
                        {generatedWill ? (
                            <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                <div className="p-4 bg-emerald-900/20 border border-emerald-500/30 rounded-xl text-emerald-400 font-medium flex items-center justify-center gap-2">
                                    <CheckCircle className="w-5 h-5" />
                                    Will Generated Successfully
                                </div>
                                <div className="flex flex-wrap justify-center gap-4">
                                    <button
                                        onClick={() => downloadPDF(generatedWill, `Will_${data.testator.fullName}.pdf`)}
                                        className="px-6 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition flex items-center gap-2 shadow-lg shadow-emerald-900/20"
                                    >
                                        <FileText className="w-4 h-4" />
                                        Download Will PDF
                                    </button>
                                    <button
                                        onClick={() => downloadPDF(signingInstructions!, 'Signing_Instructions.pdf')}
                                        className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold transition flex items-center gap-2 shadow-lg shadow-blue-900/20"
                                    >
                                        <FileText className="w-4 h-4" />
                                        Signing Instructions
                                    </button>
                                </div>
                                <div className="pt-6 border-t border-slate-700 mt-6">
                                    <p className="text-sm text-slate-400 mb-4">
                                        Next, save this draft to your secure vault and upload a signed scan once completed.
                                    </p>
                                    <button
                                        onClick={handleSaveToVault}
                                        disabled={isSaved}
                                        className={`w-full py-4 rounded-xl font-bold text-lg transition flex items-center justify-center gap-3 ${isSaved
                                            ? 'bg-slate-700 text-slate-400 cursor-not-allowed border border-slate-600'
                                            : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-xl shadow-blue-900/20'
                                            }`}
                                    >
                                        {isSaved ? (
                                            <>
                                                <ShieldCheck className="w-6 h-6" />
                                                Saved to Vault
                                            </>
                                        ) : (
                                            <>
                                                <Home className="w-6 h-6" />
                                                Save to Secure Vault
                                            </>
                                        )}
                                    </button>
                                    {isSaved && (
                                        <p className="mt-4 text-emerald-400 text-sm font-medium">
                                            ✓ Document added to your Vault. Go to the "Document Vault" tab to upload a signed copy.
                                        </p>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <button
                                onClick={handleGenerate}
                                className="px-8 py-3 bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-500 hover:to-blue-500 text-white rounded-lg font-bold text-lg shadow-lg flex items-center gap-2 mx-auto"
                            >
                                <FileText className="w-5 h-5" />
                                Generate Legal Will
                            </button>
                        )}
                    </div>
                );

            default:
                return null;
        }
    };

    const currentStep = STEPS[step - 1];

    return (
        <div className="max-w-3xl mx-auto mt-6">
            <div className="mb-8 text-center">
                <h2 className="text-3xl font-bold text-white mb-2">Create Your Legacy</h2>
                <p className="text-slate-400">UK Legal Will & Testament Generator (England & Wales)</p>
            </div>

            {/* Progress bar */}
            <div className="mb-6">
                <div className="flex justify-between text-xs text-slate-500 mb-2">
                    <span>Step {step} of {STEPS.length}</span>
                    <span>{currentStep.title}</span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-300"
                        style={{ width: `${(step / STEPS.length) * 100}%` }}
                    />
                </div>
            </div>

            {/* Main card */}
            <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
                <div className="bg-slate-900/50 p-6 border-b border-slate-700">
                    <div className="flex items-center gap-3">
                        {currentStep.icon && <currentStep.icon className="w-6 h-6 text-blue-400" />}
                        <div>
                            <h3 className="text-lg font-medium text-white">{currentStep.title}</h3>
                            <p className="text-sm text-slate-400">{currentStep.desc}</p>
                        </div>
                    </div>
                </div>

                <div className="p-6 max-h-[60vh] overflow-y-auto">
                    <ErrorList errors={errors} />
                    {renderStepContent()}
                </div>

                <div className="p-6 bg-slate-900/50 border-t border-slate-700 flex justify-between">
                    <button
                        onClick={handleBack}
                        disabled={step === 1}
                        className="px-6 py-2 rounded-lg text-slate-400 hover:text-white disabled:opacity-50 transition"
                    >
                        ← Back
                    </button>

                    {step < 12 && (
                        <button
                            onClick={handleNext}
                            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition"
                        >
                            Next Step →
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default WillWizard;