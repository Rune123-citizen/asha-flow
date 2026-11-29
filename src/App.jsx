import { useEffect, useState } from 'react';
import {
  ClipboardList,
  FileText,
  Mic,
  Wifi,
  WifiOff,
  Activity,
} from 'lucide-react';
import RecordTab from './components/RecordTab';
import PatientCardTab from './components/PatientCardTab';
import VisitLogTab from './components/VisitLogTab';
import {
  applyVoiceEdit,
  parseClinicalTranscript,
} from './engines/clinicalParser';
import { evaluateClinicalTriage } from './engines/triageEngine';
import { speakFeedback } from './engines/voiceController';

const STORAGE_KEY = 'asha_flow_visits_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState('record');
  const [language, setLanguage] = useState('hinglish');
  const [simulateUnclear, setSimulateUnclear] = useState(false);
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const [currentRecord, setCurrentRecord] = useState(null);
  const [currentTriage, setCurrentTriage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [engineNotice, setEngineNotice] = useState(
    'Local Clinical Engine active (zero secret keys required)'
  );

  const [visits, setVisits] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const isOffline = !browserOnline || simulateOffline;

  // Persist visits to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(visits));
    } catch {
      // Ignore storage quota errors
    }
  }, [visits]);

  // Listen to browser online/offline transitions
  useEffect(() => {
    const goOnline = () => setBrowserOnline(true);
    const goOffline = () => setBrowserOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Auto-mark queued visits as synced when back online
  useEffect(() => {
    if (!isOffline) {
      setVisits((prev) =>
        prev.some((v) => v.syncStatus === 'queued')
          ? prev.map((v) => ({ ...v, syncStatus: 'synced' }))
          : prev
      );
    }
  }, [isOffline]);

  // Check backend health once on startup
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (data?.llmConfigured) {
          setEngineNotice('Gemini + Local Clinical Engine active');
        } else {
          setEngineNotice('Local Clinical Engine active (API key not set — zero-key mode)');
        }
      })
      .catch(() => {
        setEngineNotice('Offline Local Clinical Engine active');
      });
  }, []);

  const handleProcessTranscript = async (transcript, opts = {}) => {
    setIsProcessing(true);

    // Always parse locally first for instant deterministic reliability
    let parsed = parseClinicalTranscript(transcript, {
      simulateUnclear: opts.simulateUnclear ?? simulateUnclear,
      language: opts.language ?? language,
    });

    // If online and not simulating unclear BP, optionally enhance via /api/extract
    if (!isOffline && !(opts.simulateUnclear ?? simulateUnclear)) {
      try {
        const res = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript, language: opts.language ?? language }),
        });
        const data = await res.json();
        if (data?.mode === 'gemini' && data?.record) {
          parsed = { ...parsed, ...data.record };
          setEngineNotice('Extracted via Gemini API + Clinical Triage Engine');
        } else if (data?.message) {
          setEngineNotice(data.message);
        }
      } catch {
        setEngineNotice('Offline — extracted via built-in Local Clinical Engine');
      }
    }

    const triage = evaluateClinicalTriage(parsed);
    setCurrentRecord(parsed);
    setCurrentTriage(triage);
    setIsProcessing(false);
    setActiveTab('card');

    if (triage?.spokenSummary) {
      speakFeedback(triage.spokenSummary, 'hi-IN');
    }
  };

  const handleVoiceEdit = (editCommand) => {
    const result = applyVoiceEdit(currentRecord, editCommand);
    if (result?.changedFields?.length) {
      const updatedTriage = evaluateClinicalTriage(result.record);
      setCurrentRecord(result.record);
      setCurrentTriage(updatedTriage);
      speakFeedback(updatedTriage.spokenSummary, 'hi-IN');
    }
    return result;
  };

  const handleConfirmSave = () => {
    if (!currentRecord || !currentTriage || currentTriage.level === 'INCOMPLETE') return;
    const entry = {
      record: currentRecord,
      triage: currentTriage,
      syncStatus: isOffline ? 'queued' : 'synced',
    };
    setVisits((prev) => [
      entry,
      ...prev.filter((v) => v.record.id !== currentRecord.id),
    ]);
    speakFeedback('Record save ho gaya hai aur referral ready hai.', 'hi-IN');
    setActiveTab('log');
  };

  const handleDeleteVisit = (id) => {
    setVisits((prev) => prev.filter((v) => v.record.id !== id));
  };

  const handleOpenVisit = (entry) => {
    setCurrentRecord(entry.record);
    setCurrentTriage(entry.triage);
    setActiveTab('card');
  };

  const queuedCount = visits.filter((v) => v.syncStatus === 'queued').length;

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center">
      {/* Mobile-First High-Contrast Shell */}
      <div className="w-full max-w-md min-h-screen bg-slate-50 flex flex-col shadow-xl border-x border-slate-200">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 leading-tight">
                ASHA-Flow
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                Voice-First Clinical Companion
              </p>
            </div>
          </div>

          {/* Offline Status / Demo Offline Toggle */}
          <button
            type="button"
            onClick={() => setSimulateOffline((o) => !o)}
            title="Tap to simulate rural offline mode"
            className={`px-2.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border ${
              isOffline
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {isOffline ? (
              <>
                <WifiOff className="w-3.5 h-3.5" /> Offline
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5" /> Online
              </>
            )}
          </button>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 p-4 pb-24 overflow-y-auto">
          {activeTab === 'record' && (
            <RecordTab
              language={language}
              onLanguageChange={setLanguage}
              simulateUnclear={simulateUnclear}
              onToggleSimulateUnclear={() => setSimulateUnclear((v) => !v)}
              onProcessTranscript={handleProcessTranscript}
              isProcessing={isProcessing}
            />
          )}

          {activeTab === 'card' && (
            <PatientCardTab
              record={currentRecord}
              triage={currentTriage}
              engineNotice={engineNotice}
              onVoiceEdit={handleVoiceEdit}
              onConfirmSave={handleConfirmSave}
              onGoToRecord={() => setActiveTab('record')}
            />
          )}

          {activeTab === 'log' && (
            <VisitLogTab
              visits={visits}
              onDeleteVisit={handleDeleteVisit}
              onOpenVisit={handleOpenVisit}
            />
          )}
        </main>

        {/* Three-Tab Bottom Navigation Bar */}
        <nav className="fixed bottom-0 w-full max-w-md bg-white border-t border-slate-200 grid grid-cols-3 z-20">
          <button
            type="button"
            onClick={() => setActiveTab('record')}
            className={`py-3 flex flex-col items-center gap-1 text-xs font-bold ${
              activeTab === 'record' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <Mic className="w-5 h-5" />
            Record
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('card')}
            className={`py-3 flex flex-col items-center gap-1 text-xs font-bold relative ${
              activeTab === 'card' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <FileText className="w-5 h-5" />
            Patient Card
            {currentTriage?.level === 'RED' && (
              <span className="absolute top-2 right-7 w-2.5 h-2.5 rounded-full bg-red-600" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`py-3 flex flex-col items-center gap-1 text-xs font-bold relative ${
              activeTab === 'log' ? 'text-blue-600' : 'text-slate-500'
            }`}
          >
            <ClipboardList className="w-5 h-5" />
            Visit Log ({visits.length})
            {queuedCount > 0 && (
              <span className="absolute top-2 right-5 w-2.5 h-2.5 rounded-full bg-amber-500" />
            )}
          </button>
        </nav>
      </div>
    </div>
  );
}