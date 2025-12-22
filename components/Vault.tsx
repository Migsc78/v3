import React, { useState, useRef, useEffect } from 'react';
import { DocumentData, DocType } from '../types';
import { extractDocumentData } from '../services/aiService';
import { Search, Upload, Plus, Camera, AlertTriangle, FileText, ShieldCheck, CheckCircle, Heart, HeartPulse, Home, Coins, Building, Award, Users } from './Icons';

// Pencil/Edit icon component
const EditIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
    </svg>
);

interface VaultProps {
    documents: DocumentData[];
    onAddDocument: (doc: DocumentData) => void;
    onDeleteDocument: (id: string) => void;
    onUpdateDocument: (doc: DocumentData) => void;
    targetDocId?: string | null;
    onClearTargetDocId?: () => void;
}

const Vault: React.FC<VaultProps> = ({ documents, onAddDocument, onDeleteDocument, onUpdateDocument, targetDocId, onClearTargetDocId }) => {
    const [isUploading, setIsUploading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [selectedDoc, setSelectedDoc] = useState<DocumentData | null>(null);

    // Auto-select document if targetDocId is provided
    useEffect(() => {
        if (targetDocId) {
            const target = documents.find(d => d.id === targetDocId);
            if (target) {
                setSelectedDoc(target);
                // Clear the target ID so it doesn't re-trigger or stick
                if (onClearTargetDocId) onClearTargetDocId();
            }
        }
    }, [targetDocId, documents, onClearTargetDocId]);
    const [showRawData, setShowRawData] = useState(false);
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const [isEditMode, setIsEditMode] = useState(false);
    const [editedDoc, setEditedDoc] = useState<DocumentData | null>(null);
    const [isSelectingType, setIsSelectingType] = useState(false);
    const [preSelectedType, setPreSelectedType] = useState<DocType | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleTypeSelect = (type: DocType) => {
        setPreSelectedType(type);
        setIsSelectingType(false);
        // Short delay to ensure state update doesn't interfere with file picker
        setTimeout(() => {
            fileInputRef.current?.click();
        }, 100);
    };

    const copyToClipboard = async (value: string, fieldName: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(fieldName);
            setTimeout(() => setCopiedField(null), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) {
            setPreSelectedType(null);
            return;
        }

        setIsUploading(true);
        setUploadError(null);

        try {
            const reader = new FileReader();
            reader.onloadend = async () => {
                const base64String = reader.result as string;
                const base64Data = base64String.split(',')[1];

                try {
                    if (selectedDoc && selectedDoc.type === DocType.WILL && !selectedDoc.isSigned) {
                        const updatedDoc: DocumentData = {
                            ...selectedDoc,
                            imageUrl: base64String,
                            isSigned: true,
                            summary: selectedDoc.summary + " (Signed copy uploaded)",
                            metadata: { ...selectedDoc.metadata, signedAt: Date.now() }
                        };
                        onUpdateDocument(updatedDoc);
                        setSelectedDoc(updatedDoc);
                        setIsUploading(false);
                        return;
                    }

                    const extracted = await extractDocumentData(base64Data, file.type, preSelectedType || undefined);
                    const finalType = preSelectedType || extracted.type || DocType.OTHER;

                    const newDoc: DocumentData = {
                        id: Date.now().toString(),
                        title: extracted.title || `New ${finalType}`,
                        type: finalType,
                        documentNumber: extracted.documentNumber,
                        firstName: extracted.firstName,
                        surname: extracted.surname,
                        dateOfBirth: extracted.dateOfBirth,
                        issueDate: extracted.issueDate,
                        expiryDate: extracted.expiryDate,
                        countryOfIssue: extracted.countryOfIssue,
                        nationality: extracted.nationality,
                        sex: extracted.sex,
                        extractedText: extracted.extractedText || "",
                        summary: extracted.summary || "",
                        imageUrl: extracted.imageUrl || base64String,
                        createdAt: Date.now()
                    };

                    onAddDocument(newDoc);
                    setPreSelectedType(null);
                } catch (err) {
                    console.error(err);
                    setUploadError("Failed to analyze document. Please try again.");
                } finally {
                    setIsUploading(false);
                }
            };
            reader.readAsDataURL(file);
        } catch (e) {
            setUploadError("Error reading file.");
            setIsUploading(false);
        }
    };

    const filteredDocs = documents.filter(doc =>
        doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.extractedText.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="max-w-6xl mx-auto">
            {/* Type Selection Modal */}
            {isSelectingType && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="bg-slate-900 border border-slate-700/50 rounded-3xl p-8 max-w-xl w-full shadow-2xl relative overflow-hidden group">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600"></div>
                        <button
                            onClick={() => setIsSelectingType(false)}
                            className="absolute top-4 right-4 text-slate-500 hover:text-white transition p-2"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                        </button>

                        <h2 className="text-2xl font-bold text-white mb-2">What are you uploading?</h2>
                        <p className="text-slate-400 mb-8">Selecting the right category ensures high-precision analysis.</p>

                        <div className="grid grid-cols-2 gap-4">
                            {[
                                { type: DocType.PASSPORT, icon: <Award className="w-5 h-5" />, label: "Passport" },
                                { type: DocType.ID_CARD, icon: <Award className="w-5 h-5" />, label: "ID Card" },
                                { type: DocType.INSURANCE, icon: <HeartPulse className="w-5 h-5" />, label: "Insurance Policy" },
                                { type: DocType.WILL, icon: <ShieldCheck className="w-5 h-5" />, label: "Signed Will" },
                                { type: DocType.LPA, icon: <ShieldCheck className="w-5 h-5" />, label: "Power of Attorney" },
                                { type: DocType.PENSION, icon: <Coins className="w-5 h-5" />, label: "Pension" },
                                { type: DocType.PROPERTY_DEED, icon: <Building className="w-5 h-5" />, label: "Property Deed" },
                                { type: DocType.OTHER, icon: <FileText className="w-5 h-5" />, label: "Generic Document" },
                            ].map((item) => (
                                <button
                                    key={item.type}
                                    onClick={() => handleTypeSelect(item.type)}
                                    className="flex items-center gap-3 p-4 bg-slate-800/50 border border-slate-700/50 hover:border-blue-500 hover:bg-slate-800 rounded-2xl transition group/item"
                                >
                                    <div className="p-2 bg-slate-700/50 group-hover/item:bg-blue-500/20 group-hover/item:text-blue-400 rounded-lg transition text-slate-400">
                                        {item.icon}
                                    </div>
                                    <span className="font-semibold text-slate-200 group-hover/item:text-white">{item.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            <header className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2">Secure Vault</h1>
                    <p className="text-slate-400">Manage and protect your critical identification and assets.</p>
                </div>

                <div className="flex gap-3">
                    <button
                        onClick={() => setIsSelectingType(true)}
                        disabled={isUploading}
                        className={`flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium transition shadow-lg shadow-blue-900/20 ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        {isUploading ? (
                            <span className="animate-pulse">Analyzing...</span>
                        ) : (
                            <>
                                <Plus className="w-5 h-5 mr-2" />
                                <span>Add Document</span>
                            </>
                        )}
                    </button>
                    <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden"
                        accept="image/*,application/pdf"
                        onChange={handleFileUpload}
                    />
                </div>
            </header>

            {uploadError && (
                <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-lg mb-6 flex items-center">
                    <AlertTriangle className="w-5 h-5 mr-2" />
                    {uploadError}
                </div>
            )}

            {/* Search Bar */}
            <div className="relative mb-8">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-slate-500" />
                </div>
                <input
                    type="text"
                    className="block w-full pl-10 pr-3 py-3 border border-slate-700 rounded-xl leading-5 bg-slate-800/50 text-slate-300 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm transition shadow-inner"
                    placeholder="Search by name, ID number, content inside documents..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>

            {/* Document Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredDocs.map(doc => {
                    const isExpiringSoon = doc.expiryDate && new Date(doc.expiryDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
                    const isExpired = doc.expiryDate && new Date(doc.expiryDate) < new Date();

                    const getDocIcon = () => {
                        switch (doc.type) {
                            case DocType.PASSPORT:
                            case DocType.ID_CARD:
                                return <Award className="w-6 h-6" />;
                            case DocType.WILL:
                            case DocType.LPA:
                            case DocType.ADVANCE_DIRECTIVE:
                                return <ShieldCheck className="w-6 h-6" />;
                            case DocType.INSURANCE:
                                return <HeartPulse className="w-6 h-6" />;
                            case DocType.PENSION:
                            case DocType.FINANCIAL:
                                return <Coins className="w-6 h-6" />;
                            case DocType.PROPERTY_DEED:
                            case DocType.VEHICLE:
                                return <Building className="w-6 h-6" />;
                            case DocType.VITAL_CERT:
                                return <Award className="w-6 h-6" />;
                            default:
                                return <FileText className="w-6 h-6" />;
                        }
                    };

                    return (
                        <div key={doc.id} className="group bg-slate-800/50 border border-slate-700/50 hover:border-blue-500/50 rounded-2xl p-5 transition-all duration-300 hover:shadow-xl hover:shadow-blue-900/10 flex flex-col h-full">
                            <div className="flex justify-between items-start mb-4">
                                <button
                                    onClick={() => setSelectedDoc(doc)}
                                    className="p-2 bg-slate-700/50 rounded-lg text-blue-400 hover:bg-slate-600 hover:text-white transition cursor-pointer"
                                    title="View Details"
                                >
                                    {getDocIcon()}
                                </button>
                                <div className="flex gap-2">
                                    {(isExpiringSoon || isExpired) && (
                                        <span className={`text-xs font-bold px-2 py-1 rounded-full ${isExpired ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                                            {isExpired ? 'EXPIRED' : 'EXPIRING SOON'}
                                        </span>
                                    )}
                                    {doc.type === DocType.WILL && (
                                        <span className={`text-xs font-bold px-2 py-1 rounded-full ${doc.isSigned ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-500/20 text-slate-400'}`}>
                                            {doc.isSigned ? 'SIGNED' : 'DRAFT'}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <h3 className="text-lg font-semibold text-white mb-1 truncate">{doc.title}</h3>
                            <p className="text-xs text-slate-400 uppercase tracking-wider mb-3">{doc.type}</p>

                            <div
                                className="relative h-32 w-full mb-4 rounded-lg overflow-hidden bg-slate-900 cursor-pointer"
                                onClick={() => setSelectedDoc(doc)}
                            >
                                <img src={doc.imageUrl} alt={doc.title} className="object-cover w-full h-full opacity-70 group-hover:opacity-100 transition-opacity" />
                            </div>

                            <div className="space-y-2 mb-4 flex-1">
                                <p className="text-sm text-slate-300 line-clamp-2">{doc.summary}</p>
                                {doc.expiryDate && (
                                    <p className="text-sm text-slate-500">
                                        Expires: <span className="text-slate-300 font-mono">{doc.expiryDate}</span>
                                    </p>
                                )}
                                {doc.issueDate && (
                                    <p className="text-sm text-slate-500">
                                        Issued: <span className="text-slate-300 font-mono">{doc.issueDate}</span>
                                    </p>
                                )}
                                {doc.documentNumber && (
                                    <p className="text-sm text-slate-500">
                                        Doc #: <span className="text-slate-300 font-mono">{doc.documentNumber}</span>
                                    </p>
                                )}
                            </div>

                            <div className="pt-4 border-t border-slate-700/50 flex justify-between items-center mt-auto">
                                <button onClick={(e) => { e.stopPropagation(); onDeleteDocument(doc.id); }} className="text-xs text-red-400 hover:text-red-300 transition">Remove</button>
                                <button
                                    onClick={() => setSelectedDoc(doc)}
                                    className="text-xs bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded transition"
                                >
                                    View Details
                                </button>
                            </div>
                        </div>
                    );
                })}

                {filteredDocs.length === 0 && !isUploading && (
                    <div className="col-span-full py-12 text-center border-2 border-dashed border-slate-800 rounded-2xl">
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-800 mb-4">
                            <FileText className="w-8 h-8 text-slate-600" />
                        </div>
                        <h3 className="text-lg font-medium text-slate-300">No documents found</h3>
                        <p className="text-slate-500 mt-1">Upload your first document to get started.</p>
                    </div>
                )}
            </div>

            {/* Document Detail Modal */}
            {
                selectedDoc && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setSelectedDoc(null)}>
                        <div
                            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col md:flex-row shadow-2xl relative"
                            onClick={e => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setSelectedDoc(null)}
                                className="absolute top-4 right-4 z-10 p-2 bg-black/50 hover:bg-black/70 rounded-full text-white transition md:hidden"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                            </button>

                            <div className="w-full md:w-1/2 bg-black/50 flex items-center justify-center p-4 border-b md:border-b-0 md:border-r border-slate-800 relative">
                                <img src={selectedDoc.imageUrl} alt={selectedDoc.title} className="max-w-full max-h-[40vh] md:max-h-[85vh] object-contain shadow-2xl" />
                            </div>

                            <div className="w-full md:w-1/2 flex flex-col h-full bg-slate-900">
                                <div className="p-8 overflow-y-auto flex-1 custom-scrollbar">
                                    <div className="flex justify-between items-start mb-6">
                                        <div>
                                            <span className="inline-block px-2 py-1 bg-blue-500/10 text-blue-400 text-xs font-bold uppercase tracking-wider rounded mb-2 border border-blue-500/20">{selectedDoc.type}</span>
                                            <div className="flex items-center gap-3">
                                                <h2 className="text-3xl font-bold text-white">{selectedDoc.title}</h2>
                                                {selectedDoc.type === DocType.WILL && (
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-tighter ${selectedDoc.isSigned ? 'bg-emerald-500 text-slate-900' : 'bg-slate-700 text-slate-400'}`}>
                                                        {selectedDoc.isSigned ? 'Signed' : 'Draft'}
                                                    </span>
                                                )}
                                                <button
                                                    onClick={() => {
                                                        if (isEditMode) {
                                                            // Cancel edit mode
                                                            setIsEditMode(false);
                                                            setEditedDoc(null);
                                                        } else {
                                                            // Enter edit mode
                                                            setIsEditMode(true);
                                                            setEditedDoc({ ...selectedDoc });
                                                        }
                                                    }}
                                                    className={`p-2 rounded-lg transition ${isEditMode ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-700/50 text-slate-400 hover:bg-blue-500/20 hover:text-blue-400'}`}
                                                    title={isEditMode ? "Cancel editing" : "Edit fields"}
                                                >
                                                    <EditIcon />
                                                </button>
                                            </div>
                                            <p className="text-slate-500 text-sm mt-1">Added on {new Date(selectedDoc.createdAt).toLocaleDateString()}</p>
                                        </div>
                                        <button onClick={() => { setSelectedDoc(null); setIsEditMode(false); setEditedDoc(null); }} className="hidden md:block text-slate-400 hover:text-white transition">
                                            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                        </button>
                                    </div>

                                    <div className="space-y-6">
                                        {/* Copyable/Editable Field Component */}
                                        {(() => {
                                            const CopyableField = ({ label, value, fieldKey }: { label: string; value?: string; fieldKey: keyof DocumentData }) => {
                                                const displayValue = isEditMode && editedDoc ? (editedDoc[fieldKey] as string) || '' : value;
                                                if (!isEditMode && !value) return null;

                                                return (
                                                    <div className={`bg-slate-800/50 p-4 rounded-xl border ${isEditMode ? 'border-amber-500/30' : 'border-slate-700'} flex justify-between items-center group hover:border-blue-500/50 transition`}>
                                                        <div className="flex-1 mr-3">
                                                            <span className="text-xs text-slate-400 block uppercase tracking-wider mb-1">{label}</span>
                                                            {isEditMode ? (
                                                                <input
                                                                    type="text"
                                                                    value={displayValue || ''}
                                                                    onChange={(e) => {
                                                                        if (editedDoc) {
                                                                            setEditedDoc({
                                                                                ...editedDoc,
                                                                                [fieldKey]: e.target.value
                                                                            });
                                                                        }
                                                                    }}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-white font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                                                    placeholder={`Enter ${label.toLowerCase()}`}
                                                                />
                                                            ) : (
                                                                <span className="text-lg text-white font-mono font-semibold">{value}</span>
                                                            )}
                                                        </div>
                                                        {!isEditMode && (
                                                            <button
                                                                onClick={() => copyToClipboard(value || '', fieldKey)}
                                                                className={`p-2 rounded-lg transition ${copiedField === fieldKey ? 'bg-green-500/20 text-green-400' : 'bg-slate-700/50 text-slate-400 hover:bg-blue-500/20 hover:text-blue-400'}`}
                                                                title="Copy to clipboard"
                                                            >
                                                                {copiedField === fieldKey ? (
                                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                                                ) : (
                                                                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                                                                )}
                                                            </button>
                                                        )}
                                                    </div>
                                                );
                                            };

                                            return (
                                                <>
                                                    {/* Identity Section */}
                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                        <CopyableField
                                                            label={selectedDoc.type === DocType.INSURANCE ? "Policy Number" : "Document Number"}
                                                            value={selectedDoc.documentNumber}
                                                            fieldKey="documentNumber"
                                                        />
                                                        {selectedDoc.type !== DocType.INSURANCE && (
                                                            <CopyableField label="Country of Issue" value={selectedDoc.countryOfIssue} fieldKey="countryOfIssue" />
                                                        )}
                                                        {selectedDoc.type !== DocType.INSURANCE && (
                                                            <CopyableField label="First Name" value={selectedDoc.firstName} fieldKey="firstName" />
                                                        )}
                                                        <CopyableField
                                                            label={selectedDoc.type === DocType.INSURANCE ? "Insurer" : "Surname"}
                                                            value={selectedDoc.surname}
                                                            fieldKey="surname"
                                                        />
                                                        {selectedDoc.type !== DocType.INSURANCE && (
                                                            <>
                                                                <CopyableField label="Date of Birth" value={selectedDoc.dateOfBirth} fieldKey="dateOfBirth" />
                                                                <CopyableField label="Sex" value={selectedDoc.sex} fieldKey="sex" />
                                                                <CopyableField label="Nationality" value={selectedDoc.nationality} fieldKey="nationality" />
                                                            </>
                                                        )}
                                                        <CopyableField
                                                            label={selectedDoc.type === DocType.INSURANCE ? "Start Date" : "Issue Date"}
                                                            value={selectedDoc.issueDate}
                                                            fieldKey="issueDate"
                                                        />
                                                        <CopyableField label="Expiry Date" value={selectedDoc.expiryDate} fieldKey="expiryDate" />
                                                    </div>

                                                    {/* No fields extracted message */}
                                                    {!selectedDoc.documentNumber && !selectedDoc.firstName && !selectedDoc.surname && !selectedDoc.expiryDate && (
                                                        <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl text-amber-400 text-sm">
                                                            <p className="font-medium">No structured data extracted.</p>
                                                            <p className="text-amber-500/80 mt-1">The OCR could not identify specific fields. Check the raw data below for details.</p>
                                                        </div>
                                                    )}

                                                    {/* Will-specific: Upload Signed Copy */}
                                                    {selectedDoc.type === DocType.WILL && !selectedDoc.isSigned && (
                                                        <div className="bg-gradient-to-r from-blue-900/40 to-indigo-900/40 border border-blue-500/30 p-6 rounded-2xl">
                                                            <div className="flex items-center gap-4 mb-4">
                                                                <div className="p-3 bg-blue-500/20 rounded-xl text-blue-400">
                                                                    <Upload className="w-6 h-6" />
                                                                </div>
                                                                <div>
                                                                    <h4 className="text-lg font-bold text-white">Upload Signed Copy</h4>
                                                                    <p className="text-sm text-slate-400">For this will to be legally binding, you must print, sign with 2 witnesses, and upload the scan.</p>
                                                                </div>
                                                            </div>
                                                            <button
                                                                onClick={() => fileInputRef.current?.click()}
                                                                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40"
                                                            >
                                                                <Camera className="w-5 h-5" />
                                                                Scan Signed Will
                                                            </button>
                                                        </div>
                                                    )}

                                                    {selectedDoc.type === DocType.WILL && selectedDoc.isSigned && (
                                                        <div className="bg-emerald-900/20 border border-emerald-500/30 p-4 rounded-xl flex items-center gap-3 text-emerald-400">
                                                            <ShieldCheck className="w-6 h-6" />
                                                            <div>
                                                                <p className="font-bold">Signed Copy Uploaded</p>
                                                                <p className="text-xs text-emerald-500/70 text-balance">This document is ready for your executors.</p>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Raw Data Accordion */}
                                                    {selectedDoc.extractedText && (
                                                        <div className="border border-slate-700 rounded-xl overflow-hidden">
                                                            <button
                                                                onClick={() => setShowRawData(!showRawData)}
                                                                className="w-full flex justify-between items-center p-4 bg-slate-800/30 hover:bg-slate-800/50 transition text-left"
                                                            >
                                                                <span className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Raw Extracted Data</span>
                                                                <svg
                                                                    xmlns="http://www.w3.org/2000/svg"
                                                                    width="20"
                                                                    height="20"
                                                                    viewBox="0 0 24 24"
                                                                    fill="none"
                                                                    stroke="currentColor"
                                                                    strokeWidth="2"
                                                                    strokeLinecap="round"
                                                                    strokeLinejoin="round"
                                                                    className={`text-slate-500 transition-transform ${showRawData ? 'rotate-180' : ''}`}
                                                                >
                                                                    <polyline points="6 9 12 15 18 9"></polyline>
                                                                </svg>
                                                            </button>
                                                            {showRawData && (
                                                                <div className="bg-slate-950 p-4 border-t border-slate-800">
                                                                    <pre className="text-xs text-slate-400 font-mono whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                                                                        {selectedDoc.extractedText}
                                                                    </pre>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                </div>

                                <div className="p-6 border-t border-slate-800 bg-slate-900 flex justify-between items-center shrink-0">
                                    <button
                                        onClick={() => { onDeleteDocument(selectedDoc.id); setSelectedDoc(null); setIsEditMode(false); setEditedDoc(null); }}
                                        className="flex items-center gap-2 px-4 py-2 text-red-400 hover:text-red-300 text-sm font-medium hover:bg-red-950/30 rounded-lg transition"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c0 1 1 2 2 2v2" /></svg>
                                        Delete Document
                                    </button>
                                    {isEditMode ? (
                                        <div className="flex gap-3">
                                            <button
                                                onClick={() => { setIsEditMode(false); setEditedDoc(null); }}
                                                className="px-6 py-2 bg-slate-700 text-white hover:bg-slate-600 rounded-lg font-medium transition"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={() => {
                                                    if (editedDoc) {
                                                        onUpdateDocument(editedDoc);
                                                        setSelectedDoc(editedDoc);
                                                        setIsEditMode(false);
                                                        setEditedDoc(null);
                                                    }
                                                }}
                                                className="px-6 py-2 bg-green-600 text-white hover:bg-green-500 rounded-lg font-bold transition flex items-center gap-2"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                                Save Changes
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            onClick={() => { setSelectedDoc(null); setIsEditMode(false); setEditedDoc(null); }}
                                            className="px-6 py-2 bg-white text-slate-900 hover:bg-slate-200 rounded-lg font-bold transition"
                                        >
                                            Done
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )
            }
        </div>
    );
};

export default Vault;