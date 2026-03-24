import React, { ReactNode } from 'react';
import { AppView } from '../types';
import { ShieldCheck, FileText, HeartPulse, LayoutDashboard, Bell } from './Icons';

interface LayoutProps {
  children: ReactNode;
  currentView: AppView;
  setView: (view: AppView) => void;
}

const Layout: React.FC<LayoutProps> = ({ children, currentView, setView }) => {
  const navItems = [
    { view: AppView.DASHBOARD, label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
    { view: AppView.VAULT, label: 'Document Vault', icon: <FileText className="w-5 h-5" /> },
    { view: AppView.WILL_WIZARD, label: 'Legacy & Will', icon: <ShieldCheck className="w-5 h-5" /> },
    { view: AppView.DEAD_MAN_SWITCH, label: 'Dead Man Switch', icon: <HeartPulse className="w-5 h-5" /> },
    { view: AppView.NOTIFICATIONS, label: 'Notifications', icon: <Bell className="w-5 h-5" /> },
  ];

  return (
    <div className="flex h-screen bg-slate-900 text-slate-100 overflow-hidden">
      {/* Sidebar - Mobile Responsive Hidden on small */}
      <div className="hidden md:flex flex-col w-64 bg-slate-950 border-r border-slate-800 print:hidden">
        <div className="p-6 flex items-center space-x-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <ShieldCheck className="text-white w-5 h-5" />
          </div>
          <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">
            LifeVault
          </span>
        </div>
        
        <nav className="flex-1 px-4 space-y-2 mt-4">
          {navItems.map((item) => (
            <button
              key={item.view}
              onClick={() => setView(item.view)}
              className={`flex items-center space-x-3 w-full p-3 rounded-lg transition-all duration-200 ${
                currentView === item.view
                  ? 'bg-blue-600/20 text-blue-400 border border-blue-600/50'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
              }`}
            >
              {item.icon}
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="bg-gradient-to-br from-indigo-900 to-purple-900 rounded-xl p-4 shadow-lg border border-indigo-500/30">
             <h4 className="text-sm font-semibold text-white mb-1">Premium Plan</h4>
             <p className="text-xs text-indigo-200 mb-3">Secure your legacy today.</p>
             <button className="w-full py-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-medium rounded transition">
               Manage Subscription
             </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Mobile Header */}
        <div className="md:hidden flex items-center justify-between p-4 bg-slate-950 border-b border-slate-800 print:hidden">
            <div className="flex items-center space-x-2">
              <ShieldCheck className="text-blue-500 w-6 h-6" />
              <span className="font-bold text-lg">LifeVault</span>
            </div>
            {/* Simple mobile menu toggle simulation */}
            <select 
              value={currentView} 
              onChange={(e) => setView(e.target.value as AppView)}
              className="bg-slate-900 text-white border border-slate-700 rounded p-1 text-sm"
            >
                {navItems.map(item => <option key={item.view} value={item.view}>{item.label}</option>)}
            </select>
        </div>

        <main className="flex-1 overflow-y-auto p-4 md:p-8 relative print:p-0 print:overflow-visible">
           {children}
        </main>
      </div>
    </div>
  );
};

export default Layout;