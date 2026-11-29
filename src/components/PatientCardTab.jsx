import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code,
  Edit3,
  Mic,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildPhcReferral } from '../engines/triageEngine';
import {
  createSpeechSession,
  isSpeechRecognitionSupported,
  speakFeedback,
  stopSpeaking,
} from '../engines/voiceController';

export default function PatientCardTab({
  record,
  triage,
  engineNotice,
  onVoiceEdit,
  onConfirmSave,
  onGoToRecord,
}) {
  const [isListeningEdit, setIsListeningEdit] = useState(false);
  const [editText, setEditText] = useState('');
  const [editFeedback, setEditFeedback] = useState('');
  const [showJson, setShowJson] = useState(false);
  const recognitionRef = useRef(null);

  if (!record || !triage) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs">
        <ShieldAlert className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-800">No Active Patient Card</h2>
        <p className="text-sm text-slate-500 mt-1 mb-5">
          Record a home visit or tap one of the preset scenarios to extract a structured clinical card.
        </p>
        <button
          type="button"
          onClick={onGoToRecord}
          className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold"
        >
          Go to Record Screen
        </button>
      </div>
    );
  }

  const referral = buildPhcReferral(record, triage);
  const isIncomplete = triage.level === 'INCOMPLETE';

  const bannerTheme = {
    red: 'bg-red-600 text-white border-red-700',
    yellow: 'bg-amber-500 text-slate-950 border-amber-600',
    green: 'bg-emerald-600 text-white border-emerald-700',
    amber: 'bg-amber-100 text-amber-950 border-amber-500',
  }[triage.color];

  const badgeTheme = {
    red: 'bg-red-100 text-red-800 border-red-300',
    yellow: 'bg-amber-100 text-amber-900 border-amber-300',
    green: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    amber: 'bg-amber-200 text-amber-950 border-amber-400',
  }[triage.color];

  const handleApplyEdit = (spokenCommand) => {
    const cmd = (spokenCommand || editText).trim();
    if (!cmd) return;

    // Voice confirm shortcut: "Haan bhej do" / "save" / "confirm"
    if (/^(?:haan|ha|yes|save|confirm|bhej\s*do)/i.test(cmd) && !isIncomplete) {
      onConfirmSave();
      setEditText('');
      return;
    }

    const result = onVoiceEdit(cmd);
    if (result?.changedFields?.length) {
      setEditFeedback(result.changedFields.join(' • '));
      setEditText('');
    } else {
      setEditFeedback('Try saying "BP 130/80 karo" or "Haan bhej do"');
    }
  };

  const handleVoiceEditMic = () => {
    if (isListeningEdit) {
      recognitionRef.current?.stop?.();
      setIsListeningEdit(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setEditFeedback('Mic unavailable — type "BP 130/80 karo" below and tap Apply.');
      return;
    }
    setEditFeedback('');
    setIsListeningEdit(true);
    let captured = '';
    recognitionRef.current = createSpeechSession({
      lang: 'en-IN',
      onInterim: (txt) => {
        captured = txt;
        setEditText(txt);
      },
      onFinal: () => {
        setIsListeningEdit(false);
        if (captured.trim()) handleApplyEdit(captured);
      },
      onError: () => setIsListeningEdit(false),
      onEnd: () => setIsListeningEdit(false),
    });
  };

  const fields = [
    { key: 'patientName', label: '1. Patient Name', value: record.patientName || 'Not specified' },
    { key: 'age', label: '2. Age', value: record.age ? `${record.age} years` : 'Not specified' },
    {
      key: 'pregnancyMonth',
      label: '3. Pregnancy Month',
      value: record.pregnancyMonth ? `${record.pregnancyMonth} months` : 'Not specified',
    },
    {
      key: 'bloodPressure',
      label: '4. Blood Pressure',
      value: record.bloodPressure?.raw || 'Unclear',
      highlightAmber: triage.flaggedField === 'bloodPressure',
    },
    {
      key: 'symptoms',
      label: '5. Symptoms (Standardized)',
      value: record.symptoms?.length ? record.symptoms.join(', ') : 'None reported',
    },
    { key: 'medicationStatus', label: '6. Medication Status', value: record.medicationStatus },
    { key: 'followUpDate', label: '7. Follow-up Date', value: record.followUpDate },
  ];

  return (
    <div className="space-y-4 pb-4">
      {/* Risk Alert Banner */}
      <div className={`rounded-2xl border-2 p-4 shadow-sm ${bannerTheme}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            {triage.level === 'GREEN' ? (
              <CheckCircle2 className="w-6 h-6 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-base font-extrabold leading-snug">
                {triage.bannerTitle}
              </h2>
              <p className="text-xs opacity-95 mt-1">{triage.bannerMessage}</p>
            </div>
          </div>
          <span
            className={`text-xs font-extrabold px-2.5 py-1 rounded-full border shrink-0 ${badgeTheme}`}
          >
            {triage.level}
          </span>
        </div>
      </div>

      {/* Spoken Read-Back Card */}
      <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3.5">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-blue-800">
            Voice Read-Back (Hinglish / Hindi)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => speakFeedback(triage.spokenSummary, 'hi-IN')}
              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Volume2 className="w-3.5 h-3.5" /> Replay
            </button>
            <button
              type="button"
              onClick={stopSpeaking}
              className="p-1 rounded-lg bg-white border border-blue-200 text-blue-700"
              aria-label="Stop speech"
            >
              <VolumeX className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <p className="text-sm font-medium text-slate-800 italic">
          "{triage.spokenSummary}"
        </p>
      </div>

      {/* 7 Structured Clinical Fields */}
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs overflow-hidden">
        {fields.map((field) => (
          <div
            key={field.key}
            className={`p-3.5 flex flex-col gap-0.5 ${
              field.highlightAmber ? 'bg-amber-50 border-l-4 border-l-amber-500' : ''
            }`}
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {field.label}
            </span>
            <span
              className={`text-base font-bold ${
                field.highlightAmber ? 'text-amber-900' : 'text-slate-900'
              }`}
            >
              {field.value}
            </span>
            {field.highlightAmber && (
              <span className="text-xs font-semibold text-amber-800 mt-1">
                Clarification needed — speak or type only BP below (e.g., "BP 145/95 karo")
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Single-Field Voice Edit / Clarification Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Edit3 className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-bold text-slate-900">
              {isIncomplete ? 'Fix Unclear BP by Voice or Tap' : 'Voice Correction / Command'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleApplyEdit('BP 130/80 karo')}
            className="text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full hover:bg-blue-100"
          >
            Try: "BP 130/80 karo"
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleVoiceEditMic}
            className={`px-3.5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-1.5 shrink-0 ${
              isListeningEdit
                ? 'bg-red-600 text-white'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            <Mic className="w-4 h-4" />
            {isListeningEdit ? 'Listening...' : 'Speak'}
          </button>
          <input
            type="text"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleApplyEdit()}
            placeholder='e.g. "BP 130/80 karo" or "Haan bhej do"'
            className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="button"
            onClick={() => handleApplyEdit()}
            className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold shrink-0"
          >
            Apply
          </button>
        </div>

        {editFeedback && (
          <p className="text-xs font-semibold text-emerald-700">{editFeedback}</p>
        )}
      </div>

      {/* Primary Action Buttons: Confirm & Save / PHC Referral */}
      <div className="space-y-2.5">
        <button
          type="button"
          disabled={isIncomplete}
          onClick={onConfirmSave}
          className={`w-full py-4 rounded-2xl font-bold text-base flex items-center justify-center gap-2 shadow-sm transition ${
            isIncomplete
              ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
              : triage.level === 'RED'
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
          }`}
        >
          <CheckCircle2 className="w-5 h-5" />
          {isIncomplete
            ? 'Verify BP Before Saving'
            : triage.level === 'RED'
            ? 'Confirm, Save & Prepare PHC Referral'
            : 'Confirm & Save to Visit Log'}
        </button>

        {!isIncomplete && triage.level === 'RED' && (
          <a
            href={referral.whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3.5 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            One-Tap Send Referral to PHC Doctor (WhatsApp)
          </a>
        )}
      </div>

      {/* Engine Status Note */}
      {engineNotice && (
        <p className="text-xs text-slate-500 text-center">{engineNotice}</p>
      )}

      {/* Collapsible Structured JSON Output */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowJson((s) => !s)}
          className="w-full px-4 py-3 flex items-center justify-between text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <span className="flex items-center gap-2">
            <Code className="w-4 h-4 text-blue-600" />
            Structured JSON Output
          </span>
          {showJson ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showJson && (
          <pre className="p-4 bg-slate-950 text-emerald-300 text-xs overflow-x-auto leading-relaxed">
            {JSON.stringify({ record, triage }, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}