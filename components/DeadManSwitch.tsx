import React, { useState, useEffect } from 'react';
import { DeadManSwitchConfig, NextOfKin, DocumentData, DocType } from '../types';
import { HeartPulse, Plus, ShieldCheck, AlertTriangle, FileText, CheckCircle } from './Icons';

interface DeadManSwitchProps {
    config: DeadManSwitchConfig;
    onUpdateConfig: (config: DeadManSwitchConfig) => void;
    documents: DocumentData[];
}

const DeadManSwitch: React.FC<DeadManSwitchProps> = ({ config, onUpdateConfig, documents }) => {
    const [newKin, setNewKin] = useState<Partial<NextOfKin>>({});
    const [isAddingKin, setIsAddingKin] = useState(false);
    const [frequency, setFrequency] = useState(config.checkInFrequencyDays);
    const [showSimulation, setShowSimulation] = useState(false);

    const daysSinceLastCheckIn = Math.floor((Date.now() - config.lastCheckIn) / (1000 * 60 * 60 * 24));
    const daysRemaining = config.checkInFrequencyDays - daysSinceLastCheckIn;
    const isDangerZone = daysRemaining <= 3;

    const handleCheckIn = () => {
        onUpdateConfig({
            ...config,
            lastCheckIn: Date.now(),
            checkInFrequencyDays: frequency // Save potentially updated frequency
        });
    };

    const addKin = () => {
        if (newKin.name && newKin.email) {
            const updatedKin = [...config.nextOfKin, newKin as NextOfKin];
            onUpdateConfig({ ...config, nextOfKin: updatedKin });
            setNewKin({});
            setIsAddingKin(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            <div className="bg-gradient-to-r from-red-900/20 to-orange-900/20 border border-red-500/30 rounded-2xl p-6 md:p-10 relative overflow-hidden">
                <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="text-center md:text-left">
                        <h2 className="text-3xl font-bold text-white mb-2 flex items-center justify-center md:justify-start gap-3">
                            <HeartPulse className="w-8 h-8 text-red-500" />
                            Pulse Monitor
                        </h2>
                        <p className="text-slate-300 max-w-lg">
                            If you don't check in within <strong className="text-white">{config.checkInFrequencyDays} days</strong>,
                            we will automatically release your vault access and instructions to your verified next of kin.
                        </p>
                        <div className="mt-4 flex items-center justify-center md:justify-start gap-4">
                            <div className="text-sm text-slate-400">
                                Status: <span className="text-emerald-400 font-bold uppercase">Active</span>
                            </div>
                            <div className="text-sm text-slate-400">
                                Last Check-in: <span className="text-white">{new Date(config.lastCheckIn).toLocaleDateString()}</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col items-center">
                        <div className={`text-5xl font-mono font-bold mb-2 ${isDangerZone ? 'text-red-500 animate-pulse' : 'text-emerald-400'}`}>
                            {daysRemaining}
                        </div>
                        <span className="text-xs uppercase tracking-widest text-slate-500">Days Remaining</span>
                        <button
                            onClick={handleCheckIn}
                            className="mt-6 px-8 py-3 bg-red-600 hover:bg-red-500 text-white rounded-full font-bold shadow-[0_0_20px_rgba(220,38,38,0.5)] transition transform hover:scale-105 active:scale-95"
                        >
                            I AM ALIVE
                        </button>
                    </div>
                </div>
            </div>

            <div className="grid md:grid-cols-2 gap-8">
                {/* Settings */}
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
                    <h3 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
                        <ShieldCheck className="w-5 h-5 text-blue-400" />
                        Configuration
                    </h3>

                    <div className="space-y-6">
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">Check-in Frequency (Days)</label>
                            <input
                                type="range"
                                min="7"
                                max="365"
                                value={frequency}
                                onChange={(e) => setFrequency(Number(e.target.value))}
                                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                            />
                            <div className="flex justify-between text-xs text-slate-500 mt-2">
                                <span>7 Days</span>
                                <span className="text-blue-400 font-bold">{frequency} Days</span>
                                <span>1 Year</span>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-2">Emergency Message</label>
                            <textarea
                                className="w-full bg-slate-900 border border-slate-700 rounded-lg p-3 text-sm text-slate-200 focus:border-blue-500 outline-none h-32"
                                placeholder="Write a message to be sent to your next of kin along with access details..."
                                value={config.messageToKin}
                                onChange={(e) => onUpdateConfig({ ...config, messageToKin: e.target.value })}
                            ></textarea>
                        </div>
                    </div>
                </div>

                {/* Next of Kin */}
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="text-xl font-semibold text-white">Next of Kin</h3>
                        <button
                            onClick={() => setIsAddingKin(!isAddingKin)}
                            className="text-xs bg-blue-600/20 text-blue-400 px-3 py-1 rounded hover:bg-blue-600/30 transition"
                        >
                            {isAddingKin ? 'Cancel' : 'Add Contact'}
                        </button>
                    </div>

                    <div className="space-y-4">
                        {config.nextOfKin.map((kin, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 bg-slate-900 rounded-lg border border-slate-800">
                                <div>
                                    <p className="font-medium text-white">{kin.name}</p>
                                    <p className="text-xs text-slate-400">{kin.relationship} • {kin.email}</p>
                                </div>
                                <span className="text-xs px-2 py-1 bg-emerald-500/10 text-emerald-500 rounded border border-emerald-500/20">Verified</span>
                            </div>
                        ))}

                        {config.nextOfKin.length === 0 && !isAddingKin && (
                            <div className="text-center py-8 text-slate-500 text-sm">
                                No trusted contacts added yet.
                            </div>
                        )}

                        {isAddingKin && (
                            <div className="bg-slate-900 p-4 rounded-lg border border-slate-700 space-y-3 animate-fade-in">
                                <input
                                    placeholder="Full Name"
                                    className="w-full bg-slate-800 border-slate-700 rounded px-3 py-2 text-sm text-white"
                                    value={newKin.name || ''}
                                    onChange={e => setNewKin({ ...newKin, name: e.target.value })}
                                />
                                <input
                                    placeholder="Email Address"
                                    className="w-full bg-slate-800 border-slate-700 rounded px-3 py-2 text-sm text-white"
                                    value={newKin.email || ''}
                                    onChange={e => setNewKin({ ...newKin, email: e.target.value })}
                                />
                                <div className="flex gap-2">
                                    <input
                                        placeholder="Relationship"
                                        className="w-1/2 bg-slate-800 border-slate-700 rounded px-3 py-2 text-sm text-white"
                                        value={newKin.relationship || ''}
                                        onChange={e => setNewKin({ ...newKin, relationship: e.target.value })}
                                    />
                                    <input
                                        placeholder="Phone (Optional)"
                                        className="w-1/2 bg-slate-800 border-slate-700 rounded px-3 py-2 text-sm text-white"
                                        value={newKin.phone || ''}
                                        onChange={e => setNewKin({ ...newKin, phone: e.target.value })}
                                    />
                                </div>
                                <button
                                    onClick={addKin}
                                    className="w-full py-2 bg-blue-600 text-white text-sm font-medium rounded hover:bg-blue-500"
                                >
                                    Save Contact
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Payload Verification - World Class Feature */}
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-8">
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h3 className="text-xl font-semibold text-white mb-1">Payload Verification</h3>
                        <p className="text-sm text-slate-400">The following documents are queued for release. Verify they are correct.</p>
                    </div>
                    <button
                        onClick={() => setShowSimulation(true)}
                        className="px-4 py-2 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 rounded-lg text-sm font-bold transition"
                    >
                        Simulate Release
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {documents.map(doc => (
                        <div key={doc.id} className="p-4 bg-slate-900/80 border border-slate-800 rounded-xl flex items-center gap-3">
                            <div className={`p-2 rounded-lg ${doc.type === DocType.WILL ? 'bg-emerald-500/10 text-emerald-400' : 'bg-blue-500/10 text-blue-400'}`}>
                                <FileText className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-white truncate">{doc.title}</p>
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-slate-500 uppercase tracking-tighter">{doc.type}</span>
                                    {doc.isSigned && (
                                        <span className="flex items-center gap-0.5 text-[10px] text-emerald-500 font-bold uppercase">
                                            <CheckCircle className="w-2.5 h-2.5" />
                                            Signed
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                    {documents.length === 0 && (
                        <div className="col-span-full py-8 text-center text-slate-500 text-sm italic">
                            No documents currently in vault to release.
                        </div>
                    )}
                </div>
            </div>

            {/* Simulation Modal */}
            {showSimulation && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-2xl overflow-hidden flex flex-col shadow-2xl">
                        <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-indigo-950/20">
                            <h3 className="text-xl font-bold text-white flex items-center gap-2">
                                <AlertTriangle className="w-6 h-6 text-indigo-400" />
                                DMS Trigger Simulation
                            </h3>
                            <button onClick={() => setShowSimulation(false)} className="text-slate-400 hover:text-white transition">
                                ✕
                            </button>
                        </div>
                        <div className="p-8 overflow-y-auto max-h-[70vh] space-y-6">
                            <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 font-serif">
                                <div className="border-b border-slate-800 pb-4 mb-6 text-sm text-slate-400">
                                    <p><strong>From:</strong> LifeVault Security (Auto-Release)</p>
                                    <p><strong>To:</strong> {config.nextOfKin[0]?.name || '[Trusted Contact Name]'}</p>
                                    <p><strong>Subject:</strong> SECURE RELEASE: Important Instructions from [Your Name]</p>
                                </div>

                                <p className="text-slate-300 italic mb-6 leading-relaxed whitespace-pre-wrap">
                                    {config.messageToKin || "Hello, I am using LifeVault to secure my future..."}
                                </p>

                                <div className="bg-blue-900/10 border border-blue-500/20 p-4 rounded-xl mb-6">
                                    <h4 className="text-sm font-bold text-blue-400 uppercase tracking-widest mb-3">Releasing Digital Assets...</h4>
                                    <ul className="space-y-2">
                                        {documents.map(doc => (
                                            <li key={doc.id} className="flex items-center gap-2 text-sm text-slate-200">
                                                <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                                                <span>{doc.title}</span>
                                                {doc.isSigned && <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 rounded border border-emerald-500/20">Signed</span>}
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <p className="text-xs text-slate-500 p-4 border-t border-slate-800 mt-8 text-center italic">
                                    This is a secure, encrypted message generated by the LifeVault Dead Man Switch protocol.
                                </p>
                            </div>
                        </div>
                        <div className="p-6 bg-slate-950 border-t border-slate-800 flex justify-end">
                            <button
                                onClick={() => setShowSimulation(false)}
                                className="px-8 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold transition"
                            >
                                End Simulation
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DeadManSwitch;