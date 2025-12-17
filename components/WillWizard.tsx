import React, { useState } from 'react';
import { generateWill } from '../services/aiService';
import { WillWizardData } from '../types';
import { FileText, ShieldCheck } from './Icons';
import { jsPDF } from "jspdf";

const WillWizard = () => {
    const [step, setStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [generatedWill, setGeneratedWill] = useState<string | null>(null);
    const [formData, setFormData] = useState<WillWizardData>({
        fullName: '',
        address: '',
        willDate: new Date().toISOString().split('T')[0],
        beneficiaries: '',
        executors: '',
        executorAddress: '',
        specificGifts: '',
        funeralWishes: ''
    });

    const handleChange = (field: keyof WillWizardData, value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleGenerate = async () => {
        setLoading(true);
        try {
            const willText = await generateWill(formData);
            setGeneratedWill(willText);
        } catch (error) {
            alert("Failed to generate will. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const downloadPDF = () => {
        if (!generatedWill) return;

        try {
            // Basic check to see if jsPDF loaded correctly
            if (typeof jsPDF === 'undefined') {
                throw new Error("PDF generator library not loaded. Please refresh and try again.");
            }

            const doc = new jsPDF();
            const pageWidth = doc.internal.pageSize.getWidth();
            const margin = 20;
            const maxLineWidth = pageWidth - (margin * 2);
            let yPosition = 20;

            // Helper to check page break
            const checkPageBreak = (heightNeeded: number) => {
                if (yPosition + heightNeeded > doc.internal.pageSize.getHeight() - margin) {
                    doc.addPage();
                    yPosition = 20;
                }
            };

            // Set default font to standard supported font
            doc.setFont("times", "normal");

            const lines = generatedWill.split('\n');

            lines.forEach((line) => {
                let text = line.trim();

                // Sanitize text: Replace smart quotes and other non-standard chars that break jsPDF default fonts
                text = text
                    .replace(/[“”]/g, '"')
                    .replace(/[‘’]/g, "'")
                    .replace(/—/g, "-")
                    .replace(/–/g, "-")
                    .replace(/…/g, "...");

                let fontSize = 12;
                let fontStyle = "normal";
                let align = "left";

                if (!text) {
                    yPosition += 5; // spacing for empty lines
                    return;
                }

                // Determine styling based on Markdown syntax
                if (text.startsWith('# ')) {
                    text = text.replace('# ', '').replace(/\*\*/g, '');
                    fontSize = 22;
                    fontStyle = "bold";
                    align = "center";
                    yPosition += 5;
                } else if (text.startsWith('## ')) {
                    text = text.replace('## ', '').replace(/\*\*/g, '');
                    fontSize = 16;
                    fontStyle = "bold";
                    align = "left";
                    yPosition += 5;
                } else if (text.startsWith('### ')) {
                    text = text.replace('### ', '').replace(/\*\*/g, '');
                    fontSize = 14;
                    fontStyle = "bold";
                    align = "left";
                    yPosition += 2;
                } else {
                    // Body text: Remove Markdown bold syntax for clean PDF text
                    text = text.replace(/\*\*/g, '');
                    fontSize = 12;
                    fontStyle = "normal";
                }

                doc.setFont("times", fontStyle);
                doc.setFontSize(fontSize);

                // Split text to fit width
                const splitText = doc.splitTextToSize(text, maxLineWidth);
                const textHeight = splitText.length * (fontSize * 0.45); // approximate height factor

                checkPageBreak(textHeight + 5);

                if (align === "center") {
                    doc.text(text, pageWidth / 2, yPosition, { align: "center" });
                } else {
                    doc.text(splitText, margin, yPosition);
                }

                yPosition += textHeight + (fontSize * 0.3);
            });

            // --- Signature Section ---
            checkPageBreak(60);
            yPosition += 15;

            doc.setFont("times", "bold");
            doc.setFontSize(14);
            doc.text("Signatures", margin, yPosition);
            yPosition += 15;

            doc.setFont("times", "normal");
            doc.setFontSize(10);
            doc.setLineWidth(0.5); // Solid line width

            // Testator
            doc.line(margin, yPosition, margin + 70, yPosition); // Solid Line
            doc.text("Signature of Testator", margin, yPosition + 5);

            doc.line(margin + 90, yPosition, margin + 160, yPosition); // Solid Line
            doc.text("Date", margin + 90, yPosition + 5);

            yPosition += 30;

            // Witnesses
            checkPageBreak(30);
            doc.line(margin, yPosition, margin + 70, yPosition);
            doc.text("Witness 1 Signature", margin, yPosition + 5);

            doc.line(margin + 90, yPosition, margin + 160, yPosition);
            doc.text("Witness 2 Signature", margin + 90, yPosition + 5);

            doc.save("LifeVault_Last_Will_and_Testament.pdf");
        } catch (e: any) {
            console.error("PDF Generation Error:", e);
            alert(`Could not generate PDF: ${e.message || "Unknown error"}. Check console for details.`);
        }
    };

    const formatBold = (text: string) => {
        const parts = text.split(/(\*\*.*?\*\*)/);
        return parts.map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) {
                return <strong key={i} className="font-bold">{part.slice(2, -2)}</strong>;
            }
            return part;
        });
    };

    const renderWillContent = (text: string) => {
        return text.split('\n').map((line, index) => {
            const cleanLine = line.trim();
            // Headers
            if (cleanLine.startsWith('### ')) return <h3 key={index} className="text-lg font-bold mb-2 mt-4 uppercase text-slate-800">{formatBold(cleanLine.replace('### ', ''))}</h3>;
            if (cleanLine.startsWith('## ')) return <h2 key={index} className="text-xl font-bold mb-3 mt-6 border-b-2 border-slate-200 pb-1 text-slate-900">{formatBold(cleanLine.replace('## ', ''))}</h2>;
            if (cleanLine.startsWith('# ')) return <h1 key={index} className="text-3xl font-serif font-bold mb-8 text-center uppercase tracking-widest text-slate-950 border-b-4 border-double border-slate-300 pb-4">{formatBold(cleanLine.replace('# ', ''))}</h1>;
            if (cleanLine.startsWith('---')) return <hr key={index} className="my-6 border-slate-300" />;

            // Empty lines
            if (cleanLine === '') return <br key={index} />;

            // Lists
            if (cleanLine.startsWith('- ')) return <li key={index} className="ml-6 list-disc mb-1">{formatBold(cleanLine.replace('- ', ''))}</li>;
            if (cleanLine.match(/^\d+\./)) return <li key={index} className="ml-6 list-decimal mb-1">{formatBold(cleanLine)}</li>;

            // Standard paragraphs
            return <p key={index} className="mb-3 text-justify leading-relaxed text-slate-800">{formatBold(line)}</p>;
        });
    };

    const steps = [
        { title: "Personal Details", fields: ["fullName", "address", "willDate"], desc: "Your details and the date this Will is being signed." },
        { title: "Executors", fields: ["executors", "executorAddress"], desc: "Who will carry out the instructions in your will? (e.g., John Smith, my brother)" },
        { title: "Beneficiaries", fields: ["beneficiaries"], desc: "Who will inherit your estate? (e.g., My wife Jane Doe, split equally among children)" },
        { title: "Specific Wishes", fields: ["specificGifts", "funeralWishes"], desc: "Any specific items to gift? Burial or cremation preferences?" }
    ];

    if (generatedWill) {
        return (
            <div className="max-w-4xl mx-auto h-full flex flex-col">
                <div className="flex justify-between items-center mb-6 print:hidden">
                    <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                        <ShieldCheck className="text-emerald-500" />
                        Your Legal Will
                    </h2>
                    <div className="flex gap-3">
                        <button onClick={() => setGeneratedWill(null)} className="px-4 py-2 text-slate-400 hover:text-white transition">Edit Details</button>
                        <button
                            type="button"
                            onClick={downloadPDF}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-lg shadow-emerald-900/20 font-medium flex items-center gap-2 transition"
                        >
                            <FileText className="w-4 h-4" />
                            Download PDF
                        </button>
                    </div>
                </div>

                {/* Document Container */}
                <div className="bg-white text-slate-900 p-12 rounded-lg shadow-2xl overflow-y-auto flex-1 font-serif leading-relaxed border-8 border-slate-200">
                    <div className="max-w-3xl mx-auto">
                        {renderWillContent(generatedWill)}
                    </div>

                    {/* Visual Signature Section (Matches PDF) */}
                    <div className="mt-16 pt-8 border-t border-slate-300 break-inside-avoid">
                        <h3 className="text-lg font-bold mb-6 uppercase text-slate-900">Signatures</h3>
                        <div className="grid grid-cols-2 gap-12 mb-12">
                            <div>
                                <div className="border-b border-black h-12 mb-2"></div>
                                <p className="text-sm">Signature of Testator</p>
                            </div>
                            <div>
                                <div className="border-b border-black h-12 mb-2"></div>
                                <p className="text-sm">Date</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-12">
                            <div>
                                <div className="border-b border-black h-12 mb-2"></div>
                                <p className="text-sm">Witness 1 Signature</p>
                            </div>
                            <div>
                                <div className="border-b border-black h-12 mb-2"></div>
                                <p className="text-sm">Witness 2 Signature</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    const currentStepData = steps[step - 1];

    return (
        <div className="max-w-2xl mx-auto mt-10 print:hidden">
            <div className="mb-8 text-center">
                <h2 className="text-3xl font-bold text-white mb-2">Create Your Legacy</h2>
                <p className="text-slate-400">UK Legal Will & Testament Generator</p>
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
                <div className="bg-slate-900/50 p-6 border-b border-slate-700 flex justify-between items-center">
                    <h3 className="text-lg font-medium text-white">Step {step} of {steps.length}: {currentStepData.title}</h3>
                    <div className="flex gap-1">
                        {steps.map((_, i) => (
                            <div key={i} className={`h-1.5 w-8 rounded-full ${i + 1 <= step ? 'bg-blue-500' : 'bg-slate-700'}`}></div>
                        ))}
                    </div>
                </div>

                <div className="p-8 space-y-6">
                    {currentStepData.desc && (
                        <p className="text-sm text-blue-200 bg-blue-900/20 border border-blue-500/20 p-3 rounded-lg">
                            {currentStepData.desc}
                        </p>
                    )}

                    {currentStepData.fields.map(field => {
                        let label = field.replace(/([A-Z])/g, ' $1').trim();
                        if (field === 'executors') label = 'Executor Full Name';
                        if (field === 'executorAddress') label = 'Executor Address';
                        if (field === 'willDate') label = 'Date of Signing';

                        return (
                            <div key={field}>
                                <label className="block text-sm font-medium text-slate-300 mb-2 capitalize">
                                    {label}
                                </label>
                                {field === 'address' || field.includes('Wishes') || field.includes('beneficiaries') || field.includes('specificGifts') ? (
                                    <textarea
                                        value={(formData as any)[field]}
                                        onChange={e => handleChange(field as keyof WillWizardData, e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent h-24"
                                        placeholder={`Enter ${label.toLowerCase()}...`}
                                    />
                                ) : field === 'willDate' ? (
                                    <input
                                        type="date"
                                        value={(formData as any)[field]}
                                        onChange={e => handleChange(field as keyof WillWizardData, e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                ) : (
                                    <input
                                        type="text"
                                        value={(formData as any)[field]}
                                        onChange={e => handleChange(field as keyof WillWizardData, e.target.value)}
                                        className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        placeholder={`Enter ${label.toLowerCase()}...`}
                                    />
                                )}
                            </div>
                        )
                    })}
                </div>

                <div className="p-6 bg-slate-900/50 border-t border-slate-700 flex justify-between">
                    <button
                        onClick={() => setStep(s => Math.max(1, s - 1))}
                        disabled={step === 1}
                        className="px-6 py-2 rounded-lg text-slate-400 hover:text-white disabled:opacity-50 transition"
                    >
                        Back
                    </button>

                    {step < steps.length ? (
                        <button
                            onClick={() => setStep(s => s + 1)}
                            className="px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition"
                        >
                            Next Step
                        </button>
                    ) : (
                        <button
                            onClick={handleGenerate}
                            disabled={loading}
                            className="px-8 py-2 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white rounded-lg font-bold shadow-lg transform transition active:scale-95 disabled:opacity-70 flex items-center"
                        >
                            {loading ? (
                                <>
                                    <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Generating Will...
                                </>
                            ) : 'Generate Legal Will'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default WillWizard;