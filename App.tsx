import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import Vault from './components/Vault';
import DeadManSwitch from './components/DeadManSwitch';
import WillWizard from './components/WillWizard';
import Dashboard from './components/Dashboard';
import NotificationCenter from './components/NotificationCenter';
import { AppView, DocumentData, DeadManSwitchConfig, DocType, NotificationSettings } from './types';

// Mock initial data
const INITIAL_DOCS: DocumentData[] = [];
const INITIAL_CONFIG: DeadManSwitchConfig = {
  checkInFrequencyDays: 30,
  lastCheckIn: Date.now(),
  nextOfKin: [],
  isActive: true,
  messageToKin: ""
};

const INITIAL_NOTIFICATIONS: NotificationSettings = {
  channels: {} as any, // Will be populated by default channels in component if empty
  defaults: {},
  overrides: {}
};

const App = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.DASHBOARD);
  const [documents, setDocuments] = useState<DocumentData[]>(() => {
    const saved = localStorage.getItem('lv_documents');
    try {
      return saved ? JSON.parse(saved) : INITIAL_DOCS;
    } catch (e) {
      console.error("Failed to parse documents from local storage", e);
      return INITIAL_DOCS;
    }
  });

  const [dmsConfig, setDmsConfig] = useState<DeadManSwitchConfig>(() => {
    const saved = localStorage.getItem('lv_config');
    try {
      return saved ? JSON.parse(saved) : INITIAL_CONFIG;
    } catch (e) {
      console.error("Failed to parse config from local storage", e);
      return INITIAL_CONFIG;
    }
  });

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() => {
    const saved = localStorage.getItem('lv_notifications');
    try {
      return saved ? JSON.parse(saved) : INITIAL_NOTIFICATIONS;
    } catch (e) {
      return INITIAL_NOTIFICATIONS;
    }
  });

  // Persistence effects
  useEffect(() => {
    localStorage.setItem('lv_documents', JSON.stringify(documents));
  }, [documents]);

  useEffect(() => {
    localStorage.setItem('lv_config', JSON.stringify(dmsConfig));
  }, [dmsConfig]);

  useEffect(() => {
    localStorage.setItem('lv_notifications', JSON.stringify(notificationSettings));
  }, [notificationSettings]);

  const addDocument = (doc: DocumentData) => {
    setDocuments(prev => [doc, ...prev]);
    setCurrentView(AppView.VAULT); // Switch to vault to see it
  };

  const deleteDocument = (id: string) => {
    if (confirm("Are you sure you want to permanently delete this document?")) {
      setDocuments(prev => prev.filter(d => d.id !== id));
    }
  };

  const updateDocument = (updatedDoc: DocumentData) => {
    setDocuments(prev => prev.map(d => d.id === updatedDoc.id ? updatedDoc : d));
  };

  const daysUntilCheckIn = Math.floor(dmsConfig.checkInFrequencyDays - (Date.now() - dmsConfig.lastCheckIn) / (1000 * 60 * 60 * 24));

  const [targetDocId, setTargetDocId] = useState<string | null>(null);

  const renderView = () => {
    switch (currentView) {
      case AppView.DASHBOARD:
        return (
          <Dashboard
            documents={documents}
            daysUntilCheckIn={daysUntilCheckIn}
            setView={setCurrentView}
            setTargetDocId={setTargetDocId}
          />
        );
      case AppView.VAULT:
        return (
          <Vault
            documents={documents}
            onAddDocument={addDocument}
            onDeleteDocument={deleteDocument}
            onUpdateDocument={updateDocument}
            targetDocId={targetDocId}
            onClearTargetDocId={() => setTargetDocId(null)}
            notificationSettings={notificationSettings}
            onUpdateNotificationSettings={setNotificationSettings}
          />
        );
      case AppView.DEAD_MAN_SWITCH:
        return <DeadManSwitch config={dmsConfig} onUpdateConfig={setDmsConfig} documents={documents} />;
      case AppView.WILL_WIZARD:
        return <WillWizard onSaveWill={addDocument} />;
      case AppView.NOTIFICATIONS:
        return <NotificationCenter settings={notificationSettings} onUpdateSettings={setNotificationSettings} />;
      default:
        return <div className="text-white">View not found</div>;
    }
  };

  return (
    <Layout currentView={currentView} setView={setCurrentView}>
      {renderView()}
    </Layout>
  );
};

export default App;