import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText } from 'lucide-react';
import type { FullAnalysisResult } from '../../models/types';
import { useTranslation } from '../../i18n/i18nContext';
import { buildDiagnosisReport, getReportCopy } from '../../services/report/diagnosisReport';
import { Button } from '../ui/primitives';

/**
 * "Save report as PDF": prints a clean one-page report with the browser's own print dialog (choose "Save as PDF").
 * The report is rendered off-screen into document.body and shown only while printing (see index.css).
 */
export const DiagnosisReportButton: React.FC<{ result: FullAnalysisResult; className?: string }> = ({ result, className }) => {
  const { locale } = useTranslation();
  const copy = getReportCopy(locale);
  const [now] = useState(() => new Date());
  const data = buildDiagnosisReport(result, copy, now);

  useEffect(() => {
    const done = () => document.body.classList.remove('printing-report');
    window.addEventListener('afterprint', done);
    return () => { window.removeEventListener('afterprint', done); done(); };
  }, []);

  const print = () => {
    document.body.classList.add('printing-report');
    // let the class apply before the dialog opens
    window.setTimeout(() => window.print(), 50);
  };

  return (
    <>
      <Button size="lg" variant="secondary" className={className} onClick={print}>
        <FileText size={18} /> {copy.savePdf}
      </Button>
      {createPortal(
        <div id="agri-report" aria-hidden="true">
          <h1>{data.title}</h1>
          <p className="report-muted">{data.generatedAt}</p>
          <div className="report-head">
            {data.imageUrl && <img src={data.imageUrl} alt="" />}
            <table>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.label}><th>{r.label}</th><td>{r.value}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.unclearNotice && <p className="report-warn">{data.unclearNotice}</p>}
          {data.sections.map((s) => (
            <section key={s.heading}>
              <h2>{s.heading}</h2>
              <ul>{s.items.map((i, k) => <li key={k}>{i}</li>)}</ul>
            </section>
          ))}
          {data.modelNote && (<section><h2>{copy.modelNote}</h2><p>{data.modelNote}</p></section>)}
          <section>
            <h2>{data.sourcesHeading}</h2>
            {data.noSourcesNote ? <p>{data.noSourcesNote}</p> : (
              <ul>{data.sources.map((s) => <li key={s.url}>{s.text}<br /><span className="report-muted">{s.url}</span></li>)}</ul>
            )}
          </section>
          <p className="report-disclaimer">{data.disclaimer}</p>
        </div>,
        document.body
      )}
    </>
  );
};
