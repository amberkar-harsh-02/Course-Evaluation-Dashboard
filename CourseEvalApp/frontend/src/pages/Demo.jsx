import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import PublicHeader from '../components/PublicHeader';
import ReportBody from '../report/ReportBody';
import { buildView, formatScore, withIgnored } from '../report/model';
import { DEMO_COURSE, DEMO_TERM, demoReport } from '../demo/demoReport';
import { useAuth } from '../auth';

/** The public demo: a real report screen on a made-up course. Changes stay in this browser tab. */
export default function Demo() {
  const { user } = useAuth();
  const [report, setReport] = useState(demoReport);
  const view = useMemo(() => buildView(report), [report]);

  const saveIgnored = async (topic, ignoredTexts) => {
    const updated = withIgnored(report, topic, ignoredTexts);
    toast.success(`Recalculated. Overall grade ${formatScore(report.overall_score)} is now ${formatScore(updated.overall_score)}. In the demo nothing is saved.`);
    setReport(updated);
  };

  return (
    <div className="min-h-screen bg-page">
      <PublicHeader onDemo />
      <div className="border-b border-accent/25 bg-accent-tint">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm sm:px-8">
          <p className="text-ink">
            <strong className="font-medium">This is a demo report on made-up comments.</strong>{' '}
            <span className="text-ink-soft">Switch the chart, open a topic, search the comments or ignore one. Nothing is saved.</span>
          </p>
          {!user && <Link to="/register" className="link font-medium">Request access to analyze your own course</Link>}
        </div>
      </div>

      <main className="page max-w-6xl space-y-8">
        <header>
          <Link to="/welcome" className="link text-sm">About CourseLens</Link>
          <h1 className="page-title mt-2">{DEMO_COURSE} <span className="text-ink-muted">({DEMO_TERM}, demo)</span></h1>
          <p className="mt-1 text-sm text-ink-muted">Example of the report you get after uploading a course evaluation file.</p>
        </header>
        <ReportBody view={view} onSaveIgnored={saveIgnored} />
      </main>
    </div>
  );
}
