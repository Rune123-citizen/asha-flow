export const PRESET_SCENARIOS = [
  {
    id: 'red-preeclampsia',
    label: 'High Risk (Pre-eclampsia)',
    badge: 'RED',
    language: 'hinglish',
    transcript:
      'Sunita Devi, age 26, 7 months pregnant, BP 145 by 95, severe headache and swollen feet, iron tablets finished.',
  },
  {
    id: 'yellow-followup',
    label: 'Moderate (Anemia / Meds)',
    badge: 'YELLOW',
    language: 'hinglish',
    transcript:
      'Kavita Kumari, age 23, 5 months pregnant, BP 134/86, chakkar aur khoon ki kami, iron tablets finished.',
  },
  {
    id: 'green-normal',
    label: 'Normal Routine Visit',
    badge: 'GREEN',
    language: 'hinglish',
    transcript:
      'Meena Devi, age 29, 4 months pregnant, BP 118/76, no complaints, iron and calcium tablets regular.',
  },
];

const SYMPTOM_DICTIONARY = [
  {
    canonical: 'Severe Headache',
    patterns: [/severe\s*headache/i, /headache/i, /sar\s*dard/i, /sir\s*dard/i, /सिर\s*दर्द/i, /सर\s*दर्द/i, /tez\s*dard/i],
  },
  {
    canonical: 'Swelling (Edema)',
    patterns: [/swollen/i, /swelling/i, /edema/i, /sujan/i, /soojan/i, /सूजन/i, /pair\s*phool/i],
  },
  {
    canonical: 'Dizziness',
    patterns: [/dizz/i, /chakkar/i, /chakar/i, /चक्कर/i, /ghoomna/i],
  },
  {
    canonical: 'Anemia / Weakness',
    patterns: [/anemia/i, /anaemia/i, /khoon\s*ki\s*kami/i, /खून\s*की\s*कमी/i, /kamzori/i, /kamjori/i, /कमजोरी/i, /weakness/i],
  },
  {
    canonical: 'Blurred Vision',
    patterns: [/blurred\s*vision/i, /blurry/i, /dhundhla/i, /धुंधला/i, /aankh.*dhundh/i],
  },
  {
    canonical: 'Vaginal Bleeding',
    patterns: [/bleeding/i, /raktsrav/i, /रक्तस्राव/i, /heavy\s*blood/i],
  },
  {
    canonical: 'Fever',
    patterns: [/fever/i, /bukhar/i, /bukhaar/i, /बुखार/i, /tap/i],
  },
  {
    canonical: 'Vomiting',
    patterns: [/vomit/i, /ulti/i, /उल्टी/i],
  },
];

function computeFollowUpDate(daysFromNow = 7) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function extractBloodPressure(text, { simulateUnclear = false } = {}) {
  if (simulateUnclear) {
    return { systolic: null, diastolic: null, raw: 'Unclear (noisy audio)', unclear: true };
  }

  // Matches: "BP 145/95", "BP 145 by 95", "blood pressure 145 over 95", "145 बटा 95"
  const bpMatch = text.match(
    /(?:bp|blood\s*pressure|बीपी)?\s*(\d{2,3})\s*(?:\/|by|over|bata|बटा)\s*(\d{2,3})/i
  );

  if (!bpMatch) {
    return { systolic: null, diastolic: null, raw: 'Not detected', unclear: true };
  }

  const systolic = parseInt(bpMatch[1], 10);
  const diastolic = parseInt(bpMatch[2], 10);

  // Guardrail: reject physiologically impossible readings rather than guessing
  const validRange =
    systolic >= 70 &&
    systolic <= 250 &&
    diastolic >= 40 &&
    diastolic <= 160 &&
    systolic > diastolic;

  if (!validRange) {
    return {
      systolic: null,
      diastolic: null,
      raw: `${systolic}/${diastolic} (ambiguous)`,
      unclear: true,
    };
  }

  return {
    systolic,
    diastolic,
    raw: `${systolic}/${diastolic} mmHg`,
    unclear: false,
  };
}

function extractPatientName(text) {
  // Explicit pattern: "name Sunita Devi" or "naam Sunita Devi"
  const explicit = text.match(/(?:name|naam|patient)\s*(?:is|hai)?\s*[:\-]?\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);
  if (explicit) {
    return toTitleCase(explicit[1].trim());
  }

  // First phrase before comma/age/pregnant/BP
  const leading = text.match(/^\s*([A-Za-z]+(?:\s+[A-Za-z]+){0,2}?)(?=\s*(?:,|age|umar|umra|\d+\s*(?:years|sal|saal|months|mahine)|bp|blood))/i);
  if (leading && leading[1].trim().length >= 3) {
    return toTitleCase(leading[1].trim());
  }

  return 'Unidentified Patient';
}

function toTitleCase(str) {
  return str
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function parseClinicalTranscript(transcript, options = {}) {
  const text = (transcript || '').trim();
  const { simulateUnclear = false, language = 'hinglish' } = options;

  const patientName = extractPatientName(text);

  // Age
  const ageMatch =
    text.match(/(?:age|umar|umra|उम्र)\s*[:\-]?\s*(\d{2})/i) ||
    text.match(/(\d{2})\s*(?:years|yrs|saal|sal|साल)/i);
  const age = ageMatch ? parseInt(ageMatch[1], 10) : null;

  // Pregnancy month
  const pregMatch =
    text.match(/(\d{1,2})\s*(?:months?|mahine|maah|महीने)\s*(?:pregnant|garbh|गर्भ)?/i) ||
    text.match(/pregnant\s*(?:for)?\s*(\d{1,2})\s*(?:months?|mahine)/i);
  const pregnancyMonth = pregMatch ? parseInt(pregMatch[1], 10) : null;

  // Blood Pressure
  const bloodPressure = extractBloodPressure(text, { simulateUnclear });

  // Symptoms (colloquial -> standardized English)
  const symptoms = [];
  for (const entry of SYMPTOM_DICTIONARY) {
    if (entry.patterns.some((rx) => rx.test(text))) {
      symptoms.push(entry.canonical);
    }
  }

  // Medication Status
  let medicationStatus = 'Regular / On track';
  if (/(?:iron|calcium|tablet|dawai|medicine|goli).*(?:finish|khatam|over|empty|nahi|stopped|missed|खत्म)/i.test(text)) {
    medicationStatus = 'Iron / IFA tablets finished — Refill needed';
  } else if (/no\s*medicine|not\s*taking/i.test(text)) {
    medicationStatus = 'Not taking prescribed supplements';
  }

  // Follow-up date
  const isUrgent =
    (!bloodPressure.unclear && (bloodPressure.systolic >= 140 || bloodPressure.diastolic >= 90)) ||
    symptoms.some((s) => ['Severe Headache', 'Swelling (Edema)', 'Vaginal Bleeding', 'Blurred Vision'].includes(s));

  const followUpDate = isUrgent ? `Immediate (Today, ${computeFollowUpDate(0)})` : computeFollowUpDate(14);

  return {
    id: `VISIT-${Date.now()}`,
    timestamp: new Date().toISOString(),
    language,
    rawTranscript: text,
    patientName,
    age,
    pregnancyMonth,
    bloodPressure,
    symptoms,
    medicationStatus,
    followUpDate,
  };
}

/**
 * Handles single-field voice corrections such as "BP 130/80 karo" or "age 28 karo"
 * without erasing the rest of the patient record.
 */
export function applyVoiceEdit(currentRecord, editTranscript) {
  if (!currentRecord) return null;
  const text = (editTranscript || '').trim();
  const updated = { ...currentRecord };
  const changedFields = [];

  // 1. BP edit
  const bpEdit = extractBloodPressure(text);
  if (!bpEdit.unclear) {
    updated.bloodPressure = bpEdit;
    changedFields.push(`BP updated to ${bpEdit.raw}`);
  }

  // 2. Age edit
  const ageMatch = text.match(/(?:age|umar|umra)\s*(?:is|ko|karo)?\s*(\d{2})/i);
  if (ageMatch) {
    updated.age = parseInt(ageMatch[1], 10);
    changedFields.push(`Age updated to ${updated.age}`);
  }

  // 3. Pregnancy month edit
  const pregMatch = text.match(/(\d{1,2})\s*(?:months?|mahine)/i);
  if (pregMatch) {
    updated.pregnancyMonth = parseInt(pregMatch[1], 10);
    changedFields.push(`Pregnancy month updated to ${updated.pregnancyMonth}`);
  }

  // 4. Medication refill edit
  if (/(?:tablet|iron|dawai).*(?:available|regular|mil\s*gayi|given)/i.test(text)) {
    updated.medicationStatus = 'Regular / On track';
    changedFields.push('Medication status updated to Regular');
  } else if (/(?:tablet|iron|dawai).*(?:finish|khatam|over)/i.test(text)) {
    updated.medicationStatus = 'Iron / IFA tablets finished — Refill needed';
    changedFields.push('Medication status updated to Refill needed');
  }

  return { record: updated, changedFields };
}