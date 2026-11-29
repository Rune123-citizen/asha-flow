import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  AlertTriangle,
  Sparkles,
  Volume2,
  SlidersHorizontal,
} from 'lucide-react';
import { PRESET_SCENARIOS } from '../engines/clinicalParser';
import {
  SUPPORTED_LANGUAGES,
  createSpeechSession,
  isSpeechRecognitionSupported,
  startAudioMeter,
} from '../engines/voiceController';

export default function RecordTab({
  language,
  onLanguageChange,
  simulateUnclear,
  onToggleSimulateUnclear,
  onProcessTranscript,
  isProcessing,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [highNoise, setHighNoise] = useState(false);
  const [micError, setMicError] = useState('');

  const recognitionRef = useRef(null);
  const stopMeterRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const latestTranscriptRef = useRef('');

  const speechSupported = isSpeechRecognitionSupported();
  const activeLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.id === language) || SUPPORTED_LANGUAGES[0];

  const cleanupRecording = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (stopMeterRef.current) {
      stopMeterRef.current();
      stopMeterRef.current = null;
    }
    setIsRecording(false);
    setAudioLevel(0);
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
      cleanupRecording();
    };
  }, []);

  const stopAndProcess = () => {
    recognitionRef.current?.stop?.();
    cleanupRecording();
    const text = latestTranscriptRef.current.trim();
    if (text) {
      onProcessTranscript(text, { simulateUnclear, language });
    }
  };

  const resetSilenceTimer = () => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      if (latestTranscriptRef.current.trim().length > 8) {
        stopAndProcess();
      }
    }, 3000);
  };

  const handleToggleMic = async () => {
    if (isRecording) {
      stopAndProcess();
      return;
    }

    setMicError('');
    setTranscript('');
    latestTranscriptRef.current = '';
    setHighNoise(false);

    if (!speechSupported) {
      setMicError(
        'Browser speech recognition not supported here. Use Chrome/Edge or tap a Preset Voice button below.'
      );
      return;
    }

    setIsRecording(true);
    stopMeterRef.current = await startAudioMeter({
      onLevel: (lvl) => setAudioLevel(lvl),
      onHighNoise: (flag) => setHighNoise(flag),
    });

    recognitionRef.current = createSpeechSession({
      lang: activeLangObj.bcp47,
      onInterim: (text) => {
        latestTranscriptRef.current = text;
        setTranscript(text);
        resetSilenceTimer();
      },
      onFinal: () => {
        // Handled cleanly in stopAndProcess
      },
      onError: (err) => {
        setMicError(err);
        cleanupRecording();
      },
      onEnd: () => {
        cleanupRecording();
      },
    });
  };

  const handlePresetClick = (scenario) => {
    setMicError('');
    setTranscript(scenario.transcript);
    latestTranscriptRef.current = scenario.transcript;
    onProcessTranscript(scenario.transcript, {
      simulateUnclear,
      language: scenario.language,
    });
  };

  const waveformBars = [0.4, 0.7, 1, 0.85, 0.55, 0.9, 0.65, 0.95, 0.75, 0.45];

  return (
    <div className="space-y-5 pb-4">
      {/* Language Chip Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Speaking Language
          </span>
          <span className="text-xs font-medium text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">
            {activeLangObj.label}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = lang.id === language;
            return (
              <button
                key={lang.id}
                type="button"
                onClick={() => onLanguageChange(lang.id)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* High Background Noise Warning */}
      {(highNoise || simulateUnclear) && (
        <div className="flex items-start gap-2.5 bg-amber-50 border-2 border-amber-400 text-amber-900 rounded-xl p-3 text-sm font-medium">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            {highNoise
              ? 'High background noise. Move closer to mic. Clipped audio will not be auto-saved.'
              : 'Demo Mode Active: Next voice note will simulate noisy/unclear BP input so you can test safety clarification.'}
          </div>
        </div>
      )}

      {/* Main Centered Blue Mic Card */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col items-center text-center">
        <p className="text-sm font-semibold text-slate-600 mb-5">
          {isRecording
            ? 'Listening... Pause 3s or tap Stop to extract'
            : 'Tap mic and speak patient visit note naturally'}
        </p>

        <button
          type="button"
          onClick={handleToggleMic}
          disabled={isProcessing}
          aria-label={isRecording ? 'Stop recording' : 'Start voice recording'}
          className={`relative w-28 h-28 rounded-full flex items-center justify-center transition-transform active:scale-95 shadow-lg ${
            isRecording
              ? 'bg-red-600 hover:bg-red-700 ring-8 ring-red-100'
              : 'bg-blue-600 hover:bg-blue-700 ring-8 ring-blue-100'
          }`}
        >
          {isRecording ? (
            <Square className="w-10 h-10 text-white fill-white" />
          ) : (
            <Mic className="w-12 h-12 text-white" />
          )}
        </button>

        {/* Live Waveform */}
        <div className="h-10 flex items-center justify-center gap-1.5 mt-5">
          {waveformBars.map((mult, idx) => {
            const heightPx = isRecording
              ? Math.max(8, Math.round((0.25 + audioLevel * 0.9) * mult * 36))
              : 6;
            return (
              <span
                key={idx}
                style={{ height: `${heightPx}px` }}
                className={`w-1.5 rounded-full transition-all duration-100 ${
                  isRecording ? 'bg-blue-600' : 'bg-slate-200'
                }`}
              />
            );
          })}
        </div>

        {/* Real-Time Transcript Box */}
        <div className="w-full mt-4 text-left">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Live Transcript (or edit manually)
          </label>
          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => {
              setTranscript(e.target.value);
              latestTranscriptRef.current = e.target.value;
            }}
            placeholder='Example: "Sunita Devi, age 26, 7 months pregnant, BP 145/95, severe headache and swollen feet, iron tablets finished."'
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {transcript.trim() && !isRecording && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() =>
                onProcessTranscript(transcript, { simulateUnclear, language })
              }
              className="mt-2.5 w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-base flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5" />
              {isProcessing ? 'Extracting Clinical Record...' : 'Extract Patient Card'}
            </button>
          )}
        </div>

        {micError && (
          <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 w-full text-left">
            {micError}
          </p>
        )}
      </div>

      {/* 3 Preset Sample Voice Buttons */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Volume2 className="w-4 h-4 text-blue-600" />
          <h2 className="text-sm font-bold text-slate-800">
            Quick Test: Preset Voice Scenarios
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2.5">
          {PRESET_SCENARIOS.map((item) => {
            const badgeStyle =
              item.badge === 'RED'
                ? 'bg-red-100 text-red-800 border-red-200'
                : item.badge === 'YELLOW'
                ? 'bg-amber-100 text-amber-800 border-amber-200'
                : 'bg-emerald-100 text-emerald-800 border-emerald-200';
            return (
              <button
                key={item.id}
                type="button"
                disabled={isProcessing}
                onClick={() => handlePresetClick(item)}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-slate-900 text-sm">
                    {item.label}
                  </span>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full border ${badgeStyle}`}
                  >
                    {item.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">
                  "{item.transcript}"
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Demo Toggle for Noisy / Unclear Input */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <SlidersHorizontal className="w-5 h-5 text-slate-600 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold text-slate-900">
              Demo Toggle: Simulate Noisy / Unclear BP
            </p>
            <p className="text-xs text-slate-500">
              Tests amber field highlight & spoken clarification follow-up
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={simulateUnclear}
          onClick={onToggleSimulateUnclear}
          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
            simulateUnclear ? 'bg-amber-500' : 'bg-slate-300'
          }`}
        >
          <span
            className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
              simulateUnclear ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
}