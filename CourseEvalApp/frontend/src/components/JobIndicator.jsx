import { useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { Link, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { jobPercent, useJobs } from '../jobs';
import { useCredits } from '../credits';

const STAGE_TEXT = { extracting: 'Reading the file', comments: 'Scoring comments', summaries: 'Writing summaries' };

/**
 * Small, always-visible progress for analyses still running, shown in the top bar on every page.
 * The layout renders it twice (phone and desktop bars); only the one with `announce` posts the "ready" notice.
 */
export default function JobIndicator({ announce = false }) {
  const { active, finished } = useJobs();
  const { refresh: refreshCredits } = useCredits();
  const announced = useRef(new Set());
  const onUploadPage = useLocation().pathname === '/new';

  // When an analysis finishes while the professor is elsewhere, say so once, with a link to the report
  useEffect(() => {
    if (!announce) return;
    finished.forEach((job) => {
      if (announced.current.has(job.job_id)) return;
      announced.current.add(job.job_id);
      refreshCredits();
      if (onUploadPage) return; // the upload page shows the result itself
      if (job.status === 'complete' && job.report_id) {
        toast.success((t) => (
          <span>
            {job.course || job.filename} is ready.{' '}
            <Link to={`/reports/${job.report_id}`} className="link" onClick={() => toast.dismiss(t.id)}>Open report</Link>
          </span>
        ), { duration: 8000 });
      } else if (job.status === 'failed') {
        toast.error(`${job.course || job.filename}: ${job.error || 'the analysis failed'}`, { duration: 8000 });
      }
    });
  }, [announce, finished, refreshCredits, onUploadPage]);

  if (!active.length || onUploadPage) return null; // the upload page has the full progress view
  const job = active[0];
  const percent = jobPercent(job);
  const label = job.status === 'queued' ? 'Waiting to start' : STAGE_TEXT[job.stage] || 'Analyzing';

  return (
    <Link to="/new" className="group flex min-w-0 items-center gap-3 rounded-full border border-accent/30 bg-accent-tint px-3 py-1.5 text-xs text-ink-soft transition-colors hover:border-accent"
          title="Open the progress of your analysis" aria-live="polite">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden="true" />
      <span className="min-w-0 truncate">
        <span className="font-medium text-ink">{job.course || job.filename}</span>
        <span> · {label}{percent !== null ? ` ${percent}%` : ''}</span>
        {active.length > 1 && <span> · +{active.length - 1} more</span>}
      </span>
      <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-line-soft" aria-hidden="true">
        <span className={`block h-full rounded-full bg-accent transition-[width] duration-500 ${percent === null ? 'w-1/4 animate-pulse' : ''}`}
              style={percent === null ? undefined : { width: `${Math.max(4, percent)}%` }} />
      </span>
    </Link>
  );
}

JobIndicator.propTypes = { announce: PropTypes.bool };
