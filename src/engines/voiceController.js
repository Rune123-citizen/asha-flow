export const SUPPORTED_LANGUAGES = [
  { id: 'hinglish', label: 'Hinglish', bcp47: 'en-IN', ttsLang: 'hi-IN' },
  { id: 'hindi', label: 'हिंदी (Hindi)', bcp47: 'hi-IN', ttsLang: 'hi-IN' },
  { id: 'telugu', label: 'తెలుగు (Telugu)', bcp47: 'te-IN', ttsLang: 'te-IN' },
  { id: 'bengali', label: 'বাংলা (Bengali)', bcp47: 'bn-IN', ttsLang: 'bn-IN' },
  { id: 'marathi', label: 'मराठी (Marathi)', bcp47: 'mr-IN', ttsLang: 'mr-IN' },
];

export function isSpeechRecognitionSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createSpeechSession({ lang = 'en-IN', onInterim, onFinal, onError, onEnd }) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    onError?.('Browser speech recognition unavailable. Use Chrome/Edge or the preset voice buttons below.');
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = lang;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const piece = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += `${piece} `;
      } else {
        interim += piece;
      }
    }
    onInterim?.((finalTranscript + interim).trim());
  };

  recognition.onerror = (event) => {
    if (event.error !== 'no-speech' && event.error !== 'aborted') {
      onError?.(`Mic error: ${event.error}`);
    }
  };

  recognition.onend = () => {
    onFinal?.(finalTranscript.trim());
    onEnd?.();
  };

  recognition.start();
  return recognition;
}

export async function startAudioMeter({ onLevel, onHighNoise }) {
  if (!navigator.mediaDevices?.getUserMedia) return () => {};

  let stream;
  let audioCtx;
  let rafId;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
    });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    let noisyFrames = 0;

    const tick = () => {
      analyser.getByteFrequencyData(dataArray);
      let sum = 0;
      for (let i = 0; i < dataArray.length; i += 1) sum += dataArray[i];
      const avg = sum / dataArray.length;
      const normalized = Math.min(1, avg / 95);
      onLevel?.(normalized);

      if (normalized > 0.78) {
        noisyFrames += 1;
        if (noisyFrames > 25) onHighNoise?.(true);
      } else {
        noisyFrames = Math.max(0, noisyFrames - 1);
        if (noisyFrames === 0) onHighNoise?.(false);
      }

      rafId = requestAnimationFrame(tick);
    };
    tick();
  } catch {
    // Mic permission denied or unavailable; waveform stays idle gracefully
  }

  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (audioCtx) audioCtx.close().catch(() => {});
    if (stream) stream.getTracks().forEach((t) => t.stop());
  };
}

export function speakFeedback(text, lang = 'hi-IN') {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2))) ||
      voices.find((v) => v.lang.toLowerCase().includes('in'));
    if (preferred) utterance.voice = preferred;

    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on headless browsers
  }
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}