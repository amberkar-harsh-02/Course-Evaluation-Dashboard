import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { api } from './api';

/**
 * The professor's analyses that are still running on the server. Shared by every page (Layout provides it), so a
 * small progress indicator can stay in the top bar while the professor moves around the site. It polls only while
 * something is running; pages call `refresh()` right after starting an analysis.
 */
const JobsContext = createContext({ active: [], finished: [], refresh: () => {} });
const ACTIVE = ['queued', 'running'];

export function JobsProvider({ children }) {
  const [active, setActive] = useState([]);
  const [finished, setFinished] = useState([]); // jobs that finished while this page was open (newest first)
  const previous = useRef([]);
  const timer = useRef(null);

  const refresh = useCallback(async () => {
    clearTimeout(timer.current);
    try {
      const jobs = await api('/analyses');
      const running = jobs.filter((j) => ACTIVE.includes(j.status));
      const justDone = jobs.filter((j) => !ACTIVE.includes(j.status) && previous.current.some((p) => p.job_id === j.job_id));
      if (justDone.length) setFinished((current) => [...justDone, ...current].slice(0, 5));
      previous.current = running;
      setActive(running);
      if (running.length) timer.current = setTimeout(refresh, 2000);
    } catch {
      /* signed out or offline: try again a little later */
      timer.current = setTimeout(refresh, 10000);
    }
  }, []);

  useEffect(() => {
    refresh();
    return () => clearTimeout(timer.current);
  }, [refresh]);

  const value = useMemo(() => ({ active, finished, refresh }), [active, finished, refresh]);
  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

JobsProvider.propTypes = { children: PropTypes.node.isRequired };

export const useJobs = () => useContext(JobsContext);

/** 0-100 for the comment step, null while extracting or waiting. */
export const jobPercent = (job) => (job.status === 'running' && job.total ? Math.round((job.done / job.total) * 100) : null);
