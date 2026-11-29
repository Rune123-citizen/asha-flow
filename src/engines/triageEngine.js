const DANGER_SYMPTOMS = [
  'Severe Headache',
  'Swelling (Edema)',
  'Vaginal Bleeding',
  'Blurred Vision',
];

export function evaluateClinicalTriage(record) {
  if (!record) return null;

  const { bloodPressure, symptoms = [], medicationStatus = '', patientName = 'Patient' } = record;

  // Safety rule: Never guess unclear clinical vitals — pause triage & ask spoken follow-up
  if (!bloodPressure || bloodPressure.unclear || !bloodPressure.systolic || !bloodPressure.diastolic) {
    return {
      level: 'INCOMPLETE',
      label: 'Clarification Needed',
      color: 'amber',
      bannerTitle: 'BP Unclear — Triage Paused',
      bannerMessage: 'Blood pressure could not be verified safely. Please re-speak or enter BP.',
      reasons: ['Blood pressure reading missing or ambiguous'],
      followUpPrompt: 'BP saaf nahi sunai diya. Kripya sirf BP dobara bol dein.',
      spokenSummary: 'BP saaf nahi sunai diya. Kripya sirf BP dobara bol dein.',
      needsReferral: false,
      flaggedField: 'bloodPressure',
    };
  }

  const { systolic, diastolic } = bloodPressure;
  const matchedDangerSigns = symptoms.filter((s) => DANGER_SYMPTOMS.includes(s));
  const reasons = [];

  // RED rules
  const isHighBP = systolic >= 140 || diastolic >= 90;
  if (isHighBP) reasons.push(`Elevated BP (${systolic}/${diastolic} mmHg >= 140/90)`);
  if (matchedDangerSigns.length > 0) {
    reasons.push(`Danger signs: ${matchedDangerSigns.join(', ')}`);
  }

  if (isHighBP || matchedDangerSigns.length > 0) {
    const isPreEclampsia = isHighBP && (symptoms.includes('Severe Headache') || symptoms.includes('Swelling (Edema)') || symptoms.includes('Blurred Vision'));
    return {
      level: 'RED',
      label: 'High Risk',
      color: 'red',
      bannerTitle: isPreEclampsia
        ? 'High Risk: Suspected Pre-eclampsia'
        : 'High Risk: Urgent Maternal Alert',
      bannerMessage: reasons.join(' • '),
      reasons,
      followUpPrompt: null,
      spokenSummary: `${patientName} ka record ban gaya hai. BP ${systolic} by ${diastolic}${matchedDangerSigns.length ? ' aur danger symptoms' : ''} Red alert hai. Kya main save karke PHC doctor ko referral bhej doon?`,
      needsReferral: true,
      flaggedField: null,
    };
  }

  // YELLOW rules
  const isBorderlineBP = (systolic >= 130 && systolic <= 139) || (diastolic >= 85 && diastolic <= 89);
  const isMedFinished = /finished|refill|not taking/i.test(medicationStatus);
  const hasMinorSymptoms = symptoms.length > 0;

  if (isBorderlineBP) reasons.push(`Borderline BP (${systolic}/${diastolic} mmHg)`);
  if (isMedFinished) reasons.push('Supplements / Iron tablets finished');
  if (hasMinorSymptoms) reasons.push(`Reported: ${symptoms.join(', ')}`);

  if (isBorderlineBP || isMedFinished || hasMinorSymptoms) {
    return {
      level: 'YELLOW',
      label: 'Moderate / Follow-up',
      color: 'yellow',
      bannerTitle: 'Moderate Risk — Follow-up & Refill Needed',
      bannerMessage: reasons.join(' • '),
      reasons,
      followUpPrompt: null,
      spokenSummary: `${patientName} ka record ban gaya hai. BP ${systolic} by ${diastolic} Yellow alert hai. Dawai aur follow-up ki zaroorat hai. Kya main save kar doon?`,
      needsReferral: false,
      flaggedField: null,
    };
  }

  // GREEN rules
  return {
    level: 'GREEN',
    label: 'Normal',
    color: 'green',
    bannerTitle: 'Normal Routine Visit',
    bannerMessage: `BP ${systolic}/${diastolic} mmHg within normal range. No danger signs reported.`,
    reasons: ['Vitals normal, no danger signs'],
    followUpPrompt: null,
    spokenSummary: `${patientName} ka record ban gaya hai. BP ${systolic} by ${diastolic} normal hai. Kya main visit save kar doon?`,
    needsReferral: false,
    flaggedField: null,
  };
}

export function buildPhcReferral(record, triage) {
  const symptomsText = record.symptoms?.length ? record.symptoms.join(', ') : 'None reported';
  const summaryText = [
    `[ASHA-Flow PHC Referral — ${triage.level} ALERT]`,
    `Patient: ${record.patientName}${record.age ? `, Age ${record.age}` : ''}`,
    `Pregnancy: ${record.pregnancyMonth ? `${record.pregnancyMonth} months` : 'Not specified'}`,
    `BP: ${record.bloodPressure?.raw || 'Unclear'}`,
    `Symptoms: ${symptomsText}`,
    `Medication: ${record.medicationStatus}`,
    `Assessment: ${triage.bannerTitle}`,
    `Follow-up: ${record.followUpDate}`,
  ].join('\n');

  const encoded = encodeURIComponent(summaryText);
  return {
    text: summaryText,
    whatsappUrl: `https://wa.me/?text=${encoded}`,
    smsUrl: `sms:?body=${encoded}`,
  };
}