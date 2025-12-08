import React, { useState, useRef } from 'react';
import { DocumentData, DocType } from '../types';
import { extractDocumentData } from '../services/geminiService';
import { Search, Upload, Plus, Camera, AlertTriangle, FileText } from './Icons';

interface VaultProps {
  documents: DocumentData[];
  onAddDocument: (doc: DocumentData) => void;
  onDeleteDocument: (id: string) => void;
}

const Vault: React.FC<VaultProps> = ({ documents, onAddDocument, onDeleteDocument }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      // Convert to base64
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = reader.result as string;
        // Remove data URL prefix for Gemini API usually, but sdk handles? 
        // SDK expects just base64 data usually if using inlineData. 
        // We will strip the prefix.
        const base64Data = base64String.split(',')[1];
        
        try {
          const extracted = await extractDocumentData(base64Data, file.type);
          
          const newDoc: DocumentData = {
            id: Date.now().toString(),
            title: extracted.title || "New Document",
            type: extracted.type || DocType.OTHER,
            expiryDate: extracted.expiryDate,
            extractedText: extracted.extractedText || "",
            summary: extracted.summary || "",
            imageUrl: base64String, // Keep full string for display
            createdAt: Date.now()
          };
          
          onAddDocument(newDoc);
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
      <header className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Secure Vault</h1>
          <p className="text-slate-400">Manage and protect your critical identification and assets.</p>
        </div>
        
        <div className="flex gap-3">
          <button 
            onClick={() => fileInputRef.current?.click()}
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
            accept="image/*"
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

            return (
            <div key={doc.id} className="group bg-slate-800/50 border border-slate-700/50 hover:border-blue-500/50 rounded-2xl p-5 transition-all duration-300 hover:shadow-xl hover:shadow-blue-900/10 flex flex-col h-full">
                <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-slate-700/50 rounded-lg text-blue-400">
                        <FileText className="w-6 h-6" />
                    </div>
                    {(isExpiringSoon || isExpired) && (
                        <span className={`text-xs font-bold px-2 py-1 rounded-full ${isExpired ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                            {isExpired ? 'EXPIRED' : 'EXPIRING SOON'}
                        </span>
                    )}
                </div>
                
                <h3 className="text-lg font-semibold text-white mb-1 truncate">{doc.title}</h3>
                <p className="text-xs text-slate-400 uppercase tracking-wider mb-3">{doc.type}</p>
                
                <div className="relative h-32 w-full mb-4 rounded-lg overflow-hidden bg-slate-900">
                    <img src={doc.imageUrl} alt={doc.title} className="object-cover w-full h-full opacity-70 group-hover:opacity-100 transition-opacity" />
                </div>

                <div className="space-y-2 mb-4 flex-1">
                    <p className="text-sm text-slate-300 line-clamp-2">{doc.summary}</p>
                    {doc.expiryDate && (
                        <p className="text-sm text-slate-500">
                            Expires: <span className="text-slate-300 font-mono">{doc.expiryDate}</span>
                        </p>
                    )}
                </div>

                <div className="pt-4 border-t border-slate-700/50 flex justify-between items-center mt-auto">
                    <button onClick={() => onDeleteDocument(doc.id)} className="text-xs text-red-400 hover:text-red-300 transition">Remove</button>
                    <button className="text-xs bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded transition">View Details</button>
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
    </div>
  );
};

export default Vault;