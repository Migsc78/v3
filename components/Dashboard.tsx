import React from 'react';
import { DocumentData, AppView } from '../types';
import { FileText, HeartPulse, AlertTriangle, ShieldCheck } from './Icons';

interface DashboardProps {
    documents: DocumentData[];
    daysUntilCheckIn: number;
    setView: (view: AppView) => void;
    setTargetDocId: (id: string) => void;
}

const Dashboard: React.FC<DashboardProps> = ({ documents, daysUntilCheckIn, setView, setTargetDocId }) => {
    const expiringSoon = documents.filter(doc => doc.expiryDate && new Date(doc.expiryDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

    return (
        <div className="max-w-6xl mx-auto space-y-8">
            <header className="mb-8 flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold text-white">Welcome Back, User</h1>
                    <p className="text-slate-400">Your legacy is secure. Here is your daily briefing.</p>
                </div>
                <button
                    onClick={() => setView(AppView.NOTIFICATIONS)}
                    className="p-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
                    title="Notification Settings"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div
                    className="bg-gradient-to-br from-blue-900/40 to-slate-900 border border-blue-500/20 p-6 rounded-2xl shadow-xl cursor-pointer hover:border-blue-500/40 transition group"
                    onClick={() => setView(AppView.VAULT)}
                >
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-medium text-blue-200 group-hover:text-blue-100 transition">Vault Status</h3>
                        <ShieldCheck className="text-emerald-400 w-6 h-6" />
                    </div>
                    <div className="text-4xl font-bold text-white mb-1">{documents.length}</div>
                    <div className="text-sm text-slate-400">Secure Documents Stored</div>
                </div>

                <div
                    className="bg-gradient-to-br from-red-900/40 to-slate-900 border border-red-500/20 p-6 rounded-2xl shadow-xl cursor-pointer hover:border-red-500/40 transition group"
                    onClick={() => setView(AppView.DEAD_MAN_SWITCH)}
                >
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-medium text-red-200 group-hover:text-red-100 transition">Dead Man Switch</h3>
                        <HeartPulse className="text-red-400 w-6 h-6" />
                    </div>
                    <div className="text-4xl font-bold text-white mb-1">{daysUntilCheckIn}</div>
                    <div className="text-sm text-slate-400">Days until protocol activation</div>
                </div>

                <div
                    className="bg-gradient-to-br from-amber-900/40 to-slate-900 border border-amber-500/20 p-6 rounded-2xl shadow-xl cursor-pointer hover:border-amber-500/40 transition group"
                    onClick={() => setView(AppView.VAULT)}
                >
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-medium text-amber-200 group-hover:text-amber-100 transition">Attention Needed</h3>
                        <AlertTriangle className="text-amber-400 w-6 h-6" />
                    </div>
                    <div className="text-4xl font-bold text-white mb-1">{expiringSoon.length}</div>
                    <div className="text-sm text-slate-400">Documents expiring soon</div>
                </div>
            </div>

            {expiringSoon.length > 0 && (
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
                    <h3 className="text-xl font-semibold text-white mb-4">Upcoming Expirations</h3>
                    <div className="space-y-3">
                        {expiringSoon.map(doc => (
                            <div
                                key={doc.id}
                                className="flex items-center justify-between p-4 bg-slate-900 rounded-xl border border-slate-800 hover:border-blue-500/50 cursor-pointer transition group"
                                onClick={() => {
                                    setTargetDocId(doc.id);
                                    setView(AppView.VAULT);
                                }}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-slate-800 rounded-lg group-hover:bg-slate-700 transition">
                                        <FileText className="text-slate-400 group-hover:text-slate-200" />
                                    </div>
                                    <div>
                                        <h4 className="font-medium text-white group-hover:text-blue-200 transition">{doc.title}</h4>
                                        <p className="text-xs text-slate-400">Expires: {doc.expiryDate}</p>
                                    </div>
                                </div>
                                <button className="text-sm text-blue-400 hover:text-blue-300">View</button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default Dashboard;