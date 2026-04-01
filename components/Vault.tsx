import React, { useState, useRef, useEffect } from 'react';
import { DocumentData, DocType, NotificationSettings, NotificationTrigger, NotificationChannel, TimeUnit } from '../types';
import { extractDocumentData } from '../services/aiService';
import { Search, Upload, Plus, Camera, AlertTriangle, FileText, ShieldCheck, CheckCircle, Heart, HeartPulse, Home, Coins, Building, Award, Users } from './Icons';

// Pencil/Edit icon component
const EditIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
    </svg>
);

const Bell: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
    </svg>
);

interface VaultProps {
    documents: DocumentData[];
    onAddDocument: (doc: DocumentData) => void;
    onDeleteDocument: (id: string) => void;
    onUpdateDocument: (doc: DocumentData) => void;
    targetDocId?: string | null;
    onClearTargetDocId?: () => void;
    notificationSettings?: NotificationSettings;
    onUpdateNotificationSettings?: (settings: NotificationSettings) => void;
}

const Vault: React.FC<VaultProps> = ({ documents, onAddDocument, onDeleteDocument, onUpdateDocument, targetDocId, onClearTargetDocId, notificationSettings, onUpdateNotificationSettings }) => {
    const [isUploading, setIsUploading] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [selectedDoc, setSelectedDoc] = useState<DocumentData | null>(null);
    const [showNotificationOverrides, setShowNotificationOverrides] = useState(false);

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

    // Sync selectedDoc with documents list (handle deletion or updates)
    useEffect(() => {
        if (selectedDoc) {
            const currentDoc = documents.find(d => d.id === selectedDoc.id);
            if (!currentDoc) {
                // Document was deleted
                setSelectedDoc(null);
            } else if (currentDoc !== selectedDoc) {
                // Document was updated (e.g. raw text or edits)
                setSelectedDoc(currentDoc);
            }
        }
    }, [documents, selectedDoc]);

    const [showRawData, setShowRawData] = useState(false);
    const [copiedField, setCopiedField] = useState<string | null>(null);
    const [isEditMode, setIsEditMode] = useState(false);
    const [editedDoc, setEditedDoc] = useState<DocumentData | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [pendingUploadType, setPendingUploadType] = useState<DocType | null>(null);
    const [showTypeSelection, setShowTypeSelection] = useState(false);

    // Step 1: User clicks Upload button -> show type selection modal
    const handleUploadClick = () => {
        setShowTypeSelection(true);
    };

    // Step 2: User selects type -> open file picker
    const handleTypeSelect = (type: DocType) => {
        setPendingUploadType(type);
        setShowTypeSelection(false);
        // Trigger file input click after a short delay to ensure modal closes
        setTimeout(() => {
            fileInputRef.current?.click();
        }, 100);
    };

    // Step 3: User selects file -> process with the pre-selected type
    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || !pendingUploadType) return;

        // Reset file input so same file can be selected again
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }

        setIsUploading(true);
        setUploadError(null);

        try {
            const imageUrl = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result as string);
                reader.readAsDataURL(file);
            });

            const base64Content = imageUrl.split(',')[1];
            const extractedData = await extractDocumentData(base64Content, file.type, pendingUploadType);

            const newDoc: DocumentData = {
                id: Date.now().toString(),
                title: extractedData.title || `${pendingUploadType} Scan`,
                type: pendingUploadType,
                extractedText: JSON.stringify(extractedData),
                summary: "AI extraction complete.",
                imageUrl,
                createdAt: Date.now(),
                ...extractedData
            };

            onAddDocument(newDoc);
        } catch (err) {
            setUploadError(err instanceof Error ? err.message : "Failed to upload and process document. Please try again.");
            console.error(err);
        } finally {
            setIsUploading(false);
            setPendingUploadType(null);
        }
    };

    const copyToClipboard = (text: string, field: string) => {
        navigator.clipboard.writeText(text);
        setCopiedField(field);
        setTimeout(() => setCopiedField(null), 2000);
    };

    const saveEdits = () => {
        if (editedDoc && selectedDoc) {
            onUpdateDocument(editedDoc);
            setSelectedDoc(editedDoc);
            setIsEditMode(false);
            setEditedDoc(null);
        }
    };

    const updateOverrideCustom = (trigger: NotificationTrigger, field: 'customAmount' | 'customUnit', value: any) => {
        if (!notificationSettings || !onUpdateNotificationSettings || !selectedDoc) return;

        const newSettings = { ...notificationSettings };
        if (!newSettings.overrides[selectedDoc.id]) newSettings.overrides[selectedDoc.id] = {};

        // Ensure trigger obj exists
        if (!newSettings.overrides[selectedDoc.id][trigger]) {
            // Init with defaults if possible, else empty
            newSettings.overrides[selectedDoc.id][trigger] = { channels: [], enabled: true };
        }

        newSettings.overrides[selectedDoc.id][trigger] = {
            ...newSettings.overrides[selectedDoc.id][trigger],
            [field]: value
        };
        onUpdateNotificationSettings(newSettings);
    };

    const getIconForType = (type: DocType) => {
        switch (type) {
            case DocType.PASSPORT: return <Award className="text-blue-400" />;
            case DocType.ID_CARD: return <Users className="text-purple-400" />;
            case DocType.INSURANCE: return <HeartPulse className="text-pink-400" />;
            case DocType.WILL: return <ShieldCheck className="text-emerald-400" />;
            case DocType.FINANCIAL: return <Coins className="text-amber-400" />;
            case DocType.PROPERTY_DEED: return <Building className="text-indigo-400" />;
            case DocType.DEAD_MAN_SWITCH: return <AlertTriangle className="text-red-400" />;
            default: return <FileText className="text-slate-400" />;
        }
    };

    // Filter documents
    const filteredDocs = documents.filter(doc =>
        doc.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="w-full h-full flex flex-col md:flex-row gap-6 p-2 md:p-0 relative">
            {/* Type Selection Modal */}
            {showTypeSelection && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 max-w-lg w-full shadow-2xl animate-in zoom-in-95 duration-200">
                        <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                            <Upload className="w-5 h-5 text-blue-400" />
                            Select Document Type
                        </h3>
                        <p className="text-slate-400 mb-6">
                            Helping the AI understand what it's looking at improves accuracy.
                        </p>

                        <div className="grid grid-cols-2 gap-3 mb-6">
                            {[
                                { type: DocType.PASSPORT, label: 'Passport', icon: Award },
                                { type: DocType.ID_CARD, label: 'ID Card', icon: Users },
                                { type: DocType.INSURANCE, label: 'Insurance Policy', icon: HeartPulse },
                                { type: DocType.WILL, label: 'Will & Testament', icon: ShieldCheck },
                                { type: DocType.FINANCIAL, label: 'Financial Record', icon: Coins },
                                { type: DocType.PROPERTY_DEED, label: 'Property Deed', icon: Building },
                                { type: DocType.OTHER, label: 'Other Document', icon: FileText },
                            ].map(option => (
                                <button
                                    key={option.type}
                                    onClick={() => handleTypeSelect(option.type)}
                                    className="flex items-center gap-3 p-3 rounded-lg bg-slate-700/50 hover:bg-blue-600/20 hover:border-blue-500/50 border border-transparent transition text-left group"
                                >
                                    <div className="p-2 rounded bg-slate-800 group-hover:bg-blue-500/20 text-slate-400 group-hover:text-blue-400 transition">
                                        <option.icon className="w-5 h-5" />
                                    </div>
                                    <span className="text-slate-200 font-medium group-hover:text-white">{option.label}</span>
                                </button>
                            ))}
                        </div>

                        <button
                            onClick={() => {
                                setShowTypeSelection(false);
                                setPendingUploadType(null);
                            }}
                            className="w-full py-3 rounded-lg text-slate-400 hover:bg-slate-700/50 transition font-medium"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Sidebar / List */}
            <div className={`w-full md:w-80 lg:w-96 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col shrink-0 ${selectedDoc ? 'hidden md:flex' : 'flex'}`}>
                <div className="p-4 border-b border-slate-800">
                    <div className="relative mb-4">
                        <Search className="absolute left-3 top-3 text-slate-500 w-5 h-5" />
                        <input
                            type="text"
                            placeholder="Search vault..."
                            className="w-full bg-slate-950 border border-slate-700 rounded-xl py-2.5 pl-10 pr-4 text-white focus:outline-none focus:border-blue-500 transition"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={handleUploadClick}
                            className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-2.5 rounded-xl font-medium transition flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20"
                        >
                            <Upload className="w-4 h-4" /> Upload
                        </button>
                        <button className="px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition border border-slate-700">
                            <Camera className="w-5 h-5" />
                        </button>
                    </div>
                    <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden"
                        accept="image/*,.pdf"
                        onChange={handleFileUpload}
                    />
                    {uploadError && (
                        <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                            {uploadError}
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-2 custom-scrollbar space-y-2">
                    {isUploading && (
                        <div className="p-4 text-center text-slate-400 animate-pulse">
                            Processing secure document...
                        </div>
                    )}

                    {filteredDocs.map(doc => (
                        <div
                            key={doc.id}
                            onClick={() => setSelectedDoc(doc)}
                            className={`p-3 rounded-xl cursor-pointer transition flex items-start gap-3 group ${selectedDoc?.id === doc.id ? 'bg-blue-600/10 border border-blue-500/30' : 'hover:bg-slate-800 border border-transparent'}`}
                        >
                            <div className={`p-2 rounded-lg ${selectedDoc?.id === doc.id ? 'bg-blue-500/20' : 'bg-slate-800 group-hover:bg-slate-700'}`}>
                                {getIconForType(doc.type)}
                            </div>
                            <div className="flex-1 min-w-0">
                                <h3 className={`font-medium truncate ${selectedDoc?.id === doc.id ? 'text-blue-100' : 'text-slate-200'}`}>{doc.title}</h3>
                                <p className="text-xs text-slate-500 truncate">{doc.type}</p>
                            </div>
                            {doc.expiryDate && (
                                <div className={`text-[10px] px-2 py-0.5 rounded-full ${new Date(doc.expiryDate) < new Date() ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                                    {new Date(doc.expiryDate) < new Date() ? 'Expired' : 'Active'}
                                </div>
                            )}
                        </div>
                    ))}

                    {filteredDocs.length === 0 && !isUploading && (
                        <div className="flex flex-col items-center justify-center h-48 text-slate-500">
                            <FileText className="w-8 h-8 mb-2 opacity-50" />
                            <p>No documents found</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Document Detail View */}
            {selectedDoc ? (
                // Use a portal or fixed overlay on mobile, but here just conditional rendering
                <div
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden flex flex-col md:flex-row shadow-2xl relative"
                    onClick={e => e.stopPropagation()}
                >
                    <button
                        onClick={() => setSelectedDoc(null)}
                        className="absolute top-4 right-4 z-10 p-2 bg-black/50 hover:bg-black/70 rounded-full text-white transition md:hidden"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>

                    <div className="w-full md:w-1/2 bg-black/50 flex items-center justify-center p-4 border-b md:border-b-0 md:border-r border-slate-800 relative">
                        <img src={selectedDoc.imageUrl} alt={selectedDoc.title} className="max-w-full max-h-[40vh] md:max-h-full object-contain shadow-2xl" />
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
                                        {notificationSettings && onUpdateNotificationSettings && (
                                            <div className="relative">
                                                <button
                                                    onClick={() => setShowNotificationOverrides(!showNotificationOverrides)}
                                                    className={`p-2 rounded-lg transition ${showNotificationOverrides ? 'bg-blue-500 text-white' : 'bg-slate-700/50 text-slate-400 hover:bg-blue-500/20 hover:text-blue-400'}`}
                                                    title="Notification Overrides"
                                                >
                                                    <Bell />
                                                </button>
                                                {showNotificationOverrides && (
                                                    <div className="absolute right-0 top-full mt-2 w-72 bg-slate-800 border border-slate-700 rounded-xl shadow-2xl p-4 z-50 animate-in fade-in slide-in-from-top-2">
                                                        <div className="flex justify-between items-center mb-3">
                                                            <h4 className="text-sm font-bold text-white">Alert Preferences</h4>
                                                            <button onClick={() => setShowNotificationOverrides(false)} className="text-slate-500 hover:text-white">&times;</button>
                                                        </div>
                                                        <p className="text-xs text-slate-400 mb-4">Override defaults for this specific document.</p>

                                                        {[NotificationTrigger.EXPIRY_1_DAY, NotificationTrigger.EXPIRY_1_WEEK, NotificationTrigger.EXPIRY_1_MONTH, NotificationTrigger.CUSTOM].map(trigger => {
                                                            const override = notificationSettings.overrides[selectedDoc.id]?.[trigger];
                                                            const isCustom = trigger === NotificationTrigger.CUSTOM;

                                                            return (
                                                                <div key={trigger} className="mb-3">
                                                                    <div className="text-[10px] uppercase font-bold text-white mb-1">{trigger}</div>

                                                                    {isCustom && override ? (
                                                                        <div className="mb-2 flex gap-1">
                                                                            <input
                                                                                type="number"
                                                                                min="1"
                                                                                className="w-12 bg-slate-900 border border-slate-700 rounded px-1 text-xs text-white"
                                                                                value={override.customAmount || 1}
                                                                                onChange={(e) => updateOverrideCustom(trigger, 'customAmount', parseInt(e.target.value))}
                                                                            />
                                                                            <select
                                                                                className="flex-1 bg-slate-900 border border-slate-700 rounded px-1 text-[10px] text-white"
                                                                                value={override.customUnit || TimeUnit.DAYS}
                                                                                onChange={(e) => updateOverrideCustom(trigger, 'customUnit', e.target.value)}
                                                                            >
                                                                                {Object.values(TimeUnit).map(unit => (
                                                                                    <option key={unit} value={unit}>{unit}</option>
                                                                                ))}
                                                                            </select>
                                                                        </div>
                                                                    ) : null}

                                                                    <div className="flex flex-wrap gap-2">
                                                                        {[NotificationChannel.EMAIL, NotificationChannel.SMS, NotificationChannel.WHATSAPP].map(channel => {
                                                                            // Safe access to defaults
                                                                            const defaultSettings = notificationSettings.defaults?.[selectedDoc.type as DocType];
                                                                            const isDefault = defaultSettings?.[trigger as NotificationTrigger]?.channels?.includes(channel);
                                                                            const isOverrideEnabled = override?.channels?.includes(channel);
                                                                            const isActive = override ? isOverrideEnabled : isDefault;

                                                                            return (
                                                                                <button
                                                                                    key={channel}
                                                                                    onClick={() => {
                                                                                        const newSettings = { ...notificationSettings };
                                                                                        if (!newSettings.overrides[selectedDoc.id]) newSettings.overrides[selectedDoc.id] = {};

                                                                                        const currentChannels = newSettings.overrides[selectedDoc.id][trigger]?.channels
                                                                                            || (notificationSettings.defaults[selectedDoc.type as DocType]?.[trigger as NotificationTrigger]?.channels || []);

                                                                                        let newChannels;
                                                                                        if (currentChannels.includes(channel)) {
                                                                                            newChannels = currentChannels.filter(c => c !== channel);
                                                                                        } else {
                                                                                            newChannels = [...currentChannels, channel];
                                                                                        }

                                                                                        newSettings.overrides[selectedDoc.id][trigger] = { channels: newChannels, enabled: true };
                                                                                        onUpdateNotificationSettings(newSettings);
                                                                                    }}
                                                                                    className={`px-2 py-1 rounded text-xs transition border ${isActive
                                                                                        ? 'bg-blue-600 border-blue-500 text-white shadow-sm shadow-blue-500/20'
                                                                                        : 'bg-slate-900 border-slate-700 text-slate-500 hover:text-slate-300'}`}
                                                                                >
                                                                                    {channel}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    <p className="text-slate-500 text-sm mt-1">Added on {new Date(selectedDoc.createdAt).toLocaleDateString()}</p>
                                </div>
                                <button onClick={() => { setSelectedDoc(null); setIsEditMode(false); setEditedDoc(null); }} className="hidden md:block text-slate-400 hover:text-white transition">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                </button>
                            </div>

                            <div className="space-y-6">
                                {/* Editable Fields UI */}
                                {isEditMode && (
                                    <div className="flex gap-2 mb-4 animate-in slide-in-from-top-2">
                                        <button onClick={saveEdits} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white py-2 rounded-lg font-medium transition">Save Changes</button>
                                        <button onClick={() => { setIsEditMode(false); setEditedDoc(null); }} className="px-4 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition">Cancel</button>
                                    </div>
                                )}

                                {/* Specific Fields per Doc Type */}
                                {selectedDoc.type === DocType.PASSPORT && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {[
                                            { label: 'First Name', fieldName: 'firstName', value: selectedDoc.firstName },
                                            { label: 'Surname', fieldName: 'surname', value: selectedDoc.surname },
                                            { label: 'Document Number', fieldName: 'documentNumber', value: selectedDoc.documentNumber },
                                            { label: 'Nationality', fieldName: 'nationality', value: selectedDoc.nationality },
                                            { label: 'Date of Birth', fieldName: 'dateOfBirth', value: selectedDoc.dateOfBirth, isDate: true },
                                            { label: 'Place of Birth', fieldName: 'placeOfBirth', value: selectedDoc.placeOfBirth },
                                            { label: 'Expiry Date', fieldName: 'expiryDate', value: selectedDoc.expiryDate, isDate: true },
                                            { label: 'Issue Date', fieldName: 'issueDate', value: selectedDoc.issueDate, isDate: true },
                                            { label: 'Country of Issue', fieldName: 'countryOfIssue', value: selectedDoc.countryOfIssue },
                                        ].map((field) => {
                                            // Auto-format date input: DD/MM/YYYY
                                            const handleDateInput = (e: React.ChangeEvent<HTMLInputElement>) => {
                                                let val = e.target.value.replace(/\D/g, ''); // Remove non-digits
                                                if (val.length > 8) val = val.slice(0, 8);

                                                // Insert slashes: DD/MM/YYYY
                                                let formatted = '';
                                                if (val.length > 0) formatted = val.slice(0, 2);
                                                if (val.length > 2) formatted += '/' + val.slice(2, 4);
                                                if (val.length > 4) formatted += '/' + val.slice(4, 8);

                                                setEditedDoc({ ...editedDoc!, [field.fieldName]: formatted });
                                            };

                                            return (
                                                <div key={field.fieldName} className="bg-slate-950 p-4 rounded-xl border border-slate-800 hover:border-slate-700 transition group relative">
                                                    <div className="text-xs text-slate-500 uppercase font-bold mb-1">{field.label}</div>
                                                    {isEditMode && editedDoc ? (
                                                        <input
                                                            type="text"
                                                            placeholder={field.isDate ? "DD/MM/YYYY" : ""}
                                                            value={(editedDoc[field.fieldName as keyof DocumentData] as string) || ''}
                                                            onChange={field.isDate ? handleDateInput : (e) => setEditedDoc({ ...editedDoc, [field.fieldName]: e.target.value })}
                                                            className="w-full bg-slate-900 border border-blue-500/50 rounded px-2 py-1 text-white text-lg font-mono focus:outline-none placeholder:text-slate-600"
                                                        />
                                                    ) : (
                                                        <div className="text-white text-lg font-mono truncate pr-10">{field.value || 'N/A'}</div>
                                                    )}
                                                    {!isEditMode && field.value && (
                                                        <button
                                                            onClick={() => copyToClipboard(field.value!, field.label)}
                                                            className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-blue-400 transition"
                                                            title="Copy to clipboard"
                                                        >
                                                            {copiedField === field.label ? <CheckCircle className="text-emerald-500 w-5 h-5" /> : <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>}
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                                {selectedDoc.type === DocType.INSURANCE && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {[
                                            { label: 'Insurance Type', fieldName: 'insuranceType', value: selectedDoc.metadata?.insuranceType },
                                            { label: 'Insurer', fieldName: 'insurer', value: selectedDoc.metadata?.insurer || selectedDoc.metadata?.provider || selectedDoc.title },
                                            { label: 'Product Name', fieldName: 'productName', value: selectedDoc.metadata?.productName },
                                            { label: 'Policy Number', fieldName: 'documentNumber', value: selectedDoc.documentNumber },
                                            { label: 'Policy Status', fieldName: 'policyStatus', value: selectedDoc.metadata?.policyStatus },
                                            { label: 'Policyholder', fieldName: 'policyholder', value: selectedDoc.metadata?.policyholder },
                                            { label: 'Insured Persons', fieldName: 'insuredPersons', value: selectedDoc.metadata?.insuredPersons?.join(', ') },
                                            { label: 'Beneficiaries', fieldName: 'beneficiaries', value: selectedDoc.metadata?.beneficiaries },
                                            { label: 'Premium Amount', fieldName: 'premiumAmount', value: selectedDoc.metadata?.premiumAmount },
                                            { label: 'Premium Frequency', fieldName: 'premiumFrequency', value: selectedDoc.metadata?.premiumFrequency },
                                            { label: 'Cover Limit', fieldName: 'coverLimit', value: selectedDoc.metadata?.coverLimit },
                                            { label: 'Excess', fieldName: 'excess', value: selectedDoc.metadata?.excess },
                                            { label: 'Effective Date', fieldName: 'commencementDate', value: selectedDoc.metadata?.commencementDate || selectedDoc.issueDate },
                                            { label: 'Renewal Date', fieldName: 'renewalDate', value: selectedDoc.metadata?.renewalDate },
                                            { label: 'Expiry Date', fieldName: 'expiryDate', value: selectedDoc.expiryDate },
                                            { label: 'Policy Type', fieldName: 'policyType', value: selectedDoc.metadata?.policyType },
                                            { label: 'Coverage Type', fieldName: 'coverageType', value: selectedDoc.metadata?.coverageType },
                                            { label: 'Cover Summary', fieldName: 'coverSummary', value: selectedDoc.metadata?.coverSummary?.join(', ') },
                                            { label: 'Top Exclusions', fieldName: 'topExclusions', value: selectedDoc.metadata?.topExclusions?.join(', ') },
                                            { label: 'Add-ons / Riders', fieldName: 'addOnsOrRiders', value: selectedDoc.metadata?.addOnsOrRiders?.join(', ') },
                                        ].map((field) => (
                                            <div key={field.fieldName} className="bg-slate-950 p-4 rounded-xl border border-slate-800 hover:border-slate-700 transition group relative">
                                                <div className="text-xs text-slate-500 uppercase font-bold mb-1">{field.label}</div>
                                                {isEditMode && editedDoc ? (
                                                    <input
                                                        type="text"
                                                        value={(field.value as string) || ''}
                                                        onChange={(e) => {
                                                            const nextValue = e.target.value;
                                                            if (field.fieldName === 'documentNumber' || field.fieldName === 'expiryDate') {
                                                                setEditedDoc({ ...editedDoc, [field.fieldName]: nextValue });
                                                            } else {
                                                                setEditedDoc({
                                                                    ...editedDoc,
                                                                    metadata: { ...(editedDoc.metadata || {}), [field.fieldName]: nextValue }
                                                                });
                                                            }
                                                        }}
                                                        className="w-full bg-slate-900 border border-blue-500/50 rounded px-2 py-1 text-white text-lg font-mono focus:outline-none"
                                                    />
                                                ) : (
                                                    <div className="text-white text-lg font-mono truncate pr-10">{field.value || 'N/A'}</div>
                                                )}
                                                {!isEditMode && field.value && (
                                                    <button
                                                        onClick={() => copyToClipboard(String(field.value), field.label)}
                                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-blue-400 transition"
                                                        title="Copy to clipboard"
                                                    >
                                                        {copiedField === field.label ? <CheckCircle className="text-emerald-500 w-5 h-5" /> : <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>}
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {selectedDoc.type === DocType.WILL && (
                                    <div className="grid grid-cols-1 gap-4">
                                        {[
                                            { label: 'Executor', fieldName: 'executor', value: selectedDoc.metadata?.executor },
                                            { label: 'Beneficiaries', fieldName: 'beneficiaries', value: selectedDoc.metadata?.beneficiaries },
                                            { label: 'Storage Location', fieldName: 'storageLocation', value: selectedDoc.metadata?.storageLocation || 'Digital Safe' },
                                        ].map((field) => (
                                            <div key={field.fieldName} className="bg-slate-950 p-4 rounded-xl border border-slate-800 hover:border-slate-700 transition group relative">
                                                <div className="text-xs text-slate-500 uppercase font-bold mb-1">{field.label}</div>
                                                <div className="text-white text-lg font-mono truncate pr-10">{field.value || 'N/A'}</div>
                                                {field.value && (
                                                    <button
                                                        onClick={() => copyToClipboard(String(field.value), field.label)}
                                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-blue-400 transition"
                                                        title="Copy to clipboard"
                                                    >
                                                        {copiedField === field.label ? <CheckCircle className="text-emerald-500 w-5 h-5" /> : <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>}
                                                    </button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                                {/* Fallback for others */}
                                {![DocType.PASSPORT, DocType.INSURANCE, DocType.WILL].includes(selectedDoc.type) && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                                            <div className="text-xs text-slate-500 uppercase font-bold mb-1">Date</div>
                                            <div className="text-white text-lg font-mono">{selectedDoc.createdAt ? new Date(selectedDoc.createdAt).toLocaleDateString() : 'N/A'}</div>
                                        </div>
                                        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                                            <div className="text-xs text-slate-500 uppercase font-bold mb-1">Type</div>
                                            <div className="text-white text-lg font-mono">{selectedDoc.type}</div>
                                        </div>
                                    </div>
                                )}

                                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 mt-6">
                                    <div className="text-xs text-slate-500 uppercase font-bold mb-2">AI Summary</div>
                                    <p className="text-slate-300 leading-relaxed">{selectedDoc.summary}</p>
                                </div>

                                {/* Raw Data Section */}
                                <div className="mt-4">
                                    <button
                                        onClick={() => setShowRawData(!showRawData)}
                                        className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-300 transition"
                                    >
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            width="16"
                                            height="16"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            className={`transform transition ${showRawData ? 'rotate-90' : ''}`}
                                        >
                                            <polyline points="9 18 15 12 9 6"></polyline>
                                        </svg>
                                        {showRawData ? 'Hide' : 'Show'} Raw OCR Data
                                    </button>

                                    {showRawData && (
                                        <div className="mt-3 bg-slate-950 border border-slate-800 rounded-xl p-4 max-h-64 overflow-y-auto">
                                            <pre className="text-xs text-slate-400 whitespace-pre-wrap font-mono">
                                                {selectedDoc.extractedText || selectedDoc.metadata?.rawText || 'No raw data available'}
                                            </pre>
                                        </div>
                                    )}
                                </div>

                                <div className="flex gap-4 mt-8 pt-6 border-t border-slate-800">
                                    <button
                                        onClick={() => onDeleteDocument(selectedDoc.id)}
                                        className="flex-1 border border-red-500/30 text-red-400 hover:bg-red-500/10 py-3 rounded-xl transition flex items-center justify-center gap-2"
                                    >
                                        <AlertTriangle className="w-4 h-4" /> Delete Document
                                    </button>
                                    <button
                                        onClick={() => alert('Secure sharing coming soon! This will allow you to share documents with trusted contacts via encrypted links.')}
                                        className="flex-1 bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-xl transition shadow-lg shadow-blue-500/20"
                                    >
                                        Share Securely
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="hidden md:flex flex-1 items-center justify-center bg-slate-900/50 border border-slate-800 rounded-2xl border-dashed">
                    <div className="text-center text-slate-500">
                        <ShieldCheck className="w-16 h-16 mx-auto mb-4 opacity-20" />
                        <p className="text-lg">Select a document to view details</p>
                    </div>
                </div>
            )}
        </div >
    );
};

export default Vault;
