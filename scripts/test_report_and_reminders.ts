/** Checks the diagnosis report content and the calendar reminder file. Run: npx tsx scripts/test_report_and_reminders.ts */
import { buildDiagnosisReport, getReportCopy } from '../src/services/report/diagnosisReport';
import { buildCarePlanFromScan, buildReminderIcs } from '../src/services/diary/plantDiaryService';
import { DISEASES_KNOWLEDGE_BASE } from '../src/data/diseasesData';

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + extra}`); };

const disease = DISEASES_KNOWLEDGE_BASE['banana-black-sigatoka'];
const base: any = {
  scanId: 'scan-1', timestamp: '2026-12-18T10:00:00.000Z', crop: { id: 'banana', name: 'Banana' }, disease,
  imageUrl: 'data:image/jpeg;base64,xx', confidence: 94.9, classProbabilities: [], rawLogits: [],
  secondPrediction: { classIndex: 1, className: 'x', displayName: 'Banana Fusarium (Panama) Wilt', probability: 3.1 },
  uncertainty: { isUncertain: false }, classifierInfo: { evaluationNote: 'Tested once on 1,241 photos from one source.' },
};
const now = new Date('2026-12-18T12:00:00Z');
const r = buildDiagnosisReport(base, getReportCopy('en'), now);
ok('report names crop and disease', r.rows.some((x) => x.value === 'Banana') && r.rows.some((x) => x.value === disease.name));
ok('report shows confidence as the app does', r.rows.some((x) => x.value === '94.9%'));
ok('report lists second guess', r.rows.some((x) => x.value.includes('3.1%')));
ok('report has management and prevention from the knowledge base', r.sections.some((s) => s.items.length > 0 && s.items[0] === disease.generalManagement[0]));
ok('report carries the model evaluation note', r.modelNote === 'Tested once on 1,241 photos from one source.');
ok('report always has the AI-suggestion disclaimer', /not a laboratory diagnosis/.test(r.disclaimer));
ok('no unclear notice on a sure result', r.unclearNotice === null);
const u = buildDiagnosisReport({ ...base, uncertainty: { isUncertain: true } }, getReportCopy('en'), now);
ok('unclear result is flagged in the report', !!u.unclearNotice);
const hi = buildDiagnosisReport(base, getReportCopy('hi'), now);
ok('Hindi report uses Hindi headings', hi.title === 'पत्ती जाँच रिपोर्ट' && /प्रयोगशाला/.test(hi.disclaimer));
const fr = buildDiagnosisReport(base, getReportCopy('fr' as any), now);
ok('other languages fall back to English', fr.title === 'Leaf diagnosis report');
ok('missing sources are stated, not hidden', (disease.sources?.length ?? 0) > 0 ? r.noSourcesNote === null : r.noSourcesNote !== null);

const plan = buildCarePlanFromScan({ plantId: 'p1', result: base, nowIso: '2026-12-18T10:00:00.000Z' });
const ics = buildReminderIcs(plan, 'Banana Plot, North', '2026-12-18T10:00:00.000Z');
ok('ics is a valid calendar wrapper', ics.startsWith('BEGIN:VCALENDAR') && ics.trimEnd().endsWith('END:VCALENDAR') && ics.includes('BEGIN:VEVENT'));
ok('ics start is the plan next-check time (3 days later, UTC)', ics.includes('DTSTART:20261221T100000Z'), ics);
ok('ics has an alert', ics.includes('BEGIN:VALARM') && ics.includes('TRIGGER:-PT15M'));
ok('ics escapes commas in text', ics.includes('Banana Plot\\, North'));
ok('ics lines end with CRLF', ics.split('\r\n').length > 10 && !/[^\r]\n/.test(ics));
ok('ics carries the safety line', ics.includes('Confirm with a local agricultural officer'));
console.log(`\nTEST RESULTS: ${pass} PASSED, ${fail} FAILED`);
process.exit(fail ? 1 : 0);
