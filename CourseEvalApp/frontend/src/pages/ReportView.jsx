import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, formatDate } from '../api';
import { buildView, cleanReport, downloadJson, formatScore, withIgnored } from '../report/model';
import ReportBody from '../report/ReportBody';
import { useReportNav } from '../reportNav';

export default function ReportView() {
  const { reportId } = useParams();
  const [meta, setMeta] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/reports/${reportId}`)
      .then((result) => { setMeta(result); setReport(cleanReport(result.report)); })
      .catch((err) => setError(err.message));
  }, [reportId]);

  const view = useMemo(() => (report ? buildView(report) : null), [report]);

  // Tell the sidebar which report is open so it can list the topics; clear it when leaving the report
  const { setOpenReport } = useReportNav();
  useEffect(() => {
    if (!view || !meta) return;
    setOpenReport({
      id: reportId, course: meta.course, term: meta.term,
      topics: view.topics.map((t) => ({ topic: t.topic, average: t.average })),
    });
  }, [view, meta, reportId, setOpenReport]);
  useEffect(() => () => setOpenReport(null), [setOpenReport]);

  const saveIgnored = async (topic, ignoredTexts) => {
    const updated = withIgnored(report, topic, ignoredTexts);
    try {
      await api(`/reports/${reportId}`, { method: 'PUT', body: { report: updated } });
      const before = formatScore(report.overall_score);
      setReport(updated);
      toast.success(`Saved. Overall grade ${before} is now ${formatScore(updated.overall_score)}.`);
    } catch (err) {
      toast.error(`Not saved: ${err.message}`);
      throw err;
    }
  };

  if (error) {
    return (
      <div className="page">
        <p className="notice-error">{error}</p>
        <Link to="/" className="btn-secondary mt-4">Back to my reports</Link>
      </div>
    );
  }
  if (!view) return <div className="page text-sm text-ink-muted">Loading report…</div>;

  return (
    <div className="page max-w-6xl space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link to="/" className="link text-sm">My reports</Link>
          <h1 className="page-title mt-2">{meta.course}{meta.term ? <span className="text-ink-muted"> ({meta.term})</span> : null}</h1>
          <p className="mt-1 text-sm text-ink-muted">Analyzed {formatDate(meta.created_at)}</p>
        </div>
        <button type="button" className="btn-secondary"
                onClick={() => downloadJson(report, `${meta.course}${meta.term ? `_${meta.term}` : ''}_report.json`)}>
          Download JSON
        </button>
      </header>

      <ReportBody view={view} onSaveIgnored={saveIgnored} />
    </div>
  );
}
