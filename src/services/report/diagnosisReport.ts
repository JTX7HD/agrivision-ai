/**
 * Builds the content of the printable diagnosis report from a scan result. Pure data, no DOM, so it can be tested.
 * The report is printed to PDF with the browser's own "Save as PDF", which keeps Hindi and every other script correct
 * (a PDF library would need an embedded font per language).
 *
 * Honesty rules: the report states the confidence as the app showed it, flags an unclear result, says it is an AI
 * suggestion and not a lab diagnosis, and repeats the model's own evaluation note when there is one. It never adds
 * chemical names or doses; management lines come only from the curated knowledge base.
 */
import type { FullAnalysisResult } from '../../models/types';
import type { Locale } from '../../i18n/types';

export interface ReportCopy {
  title: string;
  generated: string;
  crop: string;
  result: string;
  confidence: string;
  unclear: string;
  scanned: string;
  scanId: string;
  alternative: string;
  symptoms: string;
  steps: string;
  prevention: string;
  modelNote: string;
  sources: string;
  checkedOn: string;
  disclaimer: string;
  noSources: string;
  savePdf: string;
}

const en: ReportCopy = {
  title: 'Leaf diagnosis report',
  generated: 'Generated',
  crop: 'Crop',
  result: 'Result',
  confidence: 'Confidence',
  unclear: 'The AI was not sure about this photo. Retake it in daylight or ask an agricultural officer before treating.',
  scanned: 'Photo scanned',
  scanId: 'Scan ID',
  alternative: 'Second most likely',
  symptoms: 'What this disease looks like',
  steps: 'What to do',
  prevention: 'How to prevent it',
  modelNote: 'About the AI model',
  sources: 'Sources checked',
  checkedOn: 'checked',
  disclaimer:
    'This is an AI suggestion from one photo, not a laboratory diagnosis. Confirm with a local agricultural officer or Krishi Vigyan Kendra before spraying or removing plants. Follow the product label for any treatment.',
  noSources: 'The advice above has not been checked line by line against a published guide yet.',
  savePdf: 'Save report as PDF',
};

const hi: ReportCopy = {
  title: 'पत्ती जाँच रिपोर्ट',
  generated: 'बनाई गई',
  crop: 'फसल',
  result: 'नतीजा',
  confidence: 'भरोसा',
  unclear: 'AI को इस फोटो पर पक्का भरोसा नहीं था। दवा डालने से पहले दिन की रोशनी में दोबारा फोटो लें या कृषि अधिकारी से पूछें।',
  scanned: 'जाँची गई फोटो',
  scanId: 'स्कैन आईडी',
  alternative: 'दूसरा सबसे संभावित',
  symptoms: 'यह रोग कैसा दिखता है',
  steps: 'क्या करें',
  prevention: 'बचाव कैसे करें',
  modelNote: 'AI मॉडल के बारे में',
  sources: 'जाँचे गए स्रोत',
  checkedOn: 'जाँचा गया',
  disclaimer:
    'यह एक फोटो पर AI का सुझाव है, प्रयोगशाला की जाँच नहीं। दवा छिड़कने या पौधे हटाने से पहले स्थानीय कृषि अधिकारी या कृषि विज्ञान केंद्र से पुष्टि करें। किसी भी दवा के लिए उत्पाद के लेबल का पालन करें।',
  noSources: 'ऊपर की सलाह अभी किसी प्रकाशित गाइड से पंक्ति-दर-पंक्ति जाँची नहीं गई है।',
  savePdf: 'रिपोर्ट PDF में सहेजें',
};

export function getReportCopy(locale: Locale): ReportCopy {
  return locale === 'hi' ? hi : en;
}

export interface ReportData {
  title: string;
  generatedAt: string;
  rows: { label: string; value: string }[];
  unclearNotice: string | null;
  sections: { heading: string; items: string[] }[];
  modelNote: string | null;
  sources: { text: string; url: string }[];
  sourcesHeading: string;
  noSourcesNote: string | null;
  disclaimer: string;
  imageUrl: string;
}

const clean = (lines: string[] | undefined): string[] => (lines ?? []).map((l) => l.trim()).filter(Boolean);

export function buildDiagnosisReport(result: FullAnalysisResult, copy: ReportCopy, now: Date = new Date()): ReportData {
  const unclear = Boolean(result.uncertainty?.isUncertain);
  const rows = [
    { label: copy.crop, value: result.crop.name },
    { label: copy.result, value: result.disease.name },
    { label: copy.confidence, value: `${result.confidence.toFixed(1)}%` },
    { label: copy.scanned, value: new Date(result.timestamp).toLocaleString() },
    { label: copy.scanId, value: result.scanId },
  ];
  if (result.secondPrediction) {
    rows.splice(3, 0, {
      label: copy.alternative,
      value: `${result.secondPrediction.displayName} (${result.secondPrediction.probability.toFixed(1)}%)`,
    });
  }

  const sections = [
    { heading: copy.symptoms, items: clean(result.disease.commonSymptoms) },
    { heading: copy.steps, items: clean(result.disease.generalManagement) },
    { heading: copy.prevention, items: clean(result.disease.preventativeMeasures) },
  ].filter((s) => s.items.length > 0);

  const sources = (result.disease.sources ?? []).map((s) => ({
    text: `${s.title}, ${s.publisher} (${copy.checkedOn} ${s.checked})`,
    url: s.url,
  }));

  return {
    title: copy.title,
    generatedAt: `${copy.generated}: ${now.toLocaleString()}`,
    rows,
    unclearNotice: unclear ? copy.unclear : null,
    sections,
    modelNote: result.classifierInfo?.evaluationNote?.trim() || null,
    sources,
    sourcesHeading: copy.sources,
    noSourcesNote: sources.length === 0 ? copy.noSources : null,
    disclaimer: copy.disclaimer,
    imageUrl: result.imageUrl,
  };
}
