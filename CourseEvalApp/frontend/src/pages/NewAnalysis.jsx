import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PropTypes from 'prop-types';
import { api, formatMoney } from '../api';
import { useAuth } from '../auth';
import { useCredits } from '../credits';
import { useJobs } from '../jobs';

const FORMATS = [
  { label: 'PDF', ext: ['pdf'] },
  { label: 'Word', ext: ['docx'] },
  { label: 'Excel', ext: ['xlsx', 'xls'] },
  { label: 'CSV', ext: ['csv'] },
];
const ACCEPTED = FORMATS.flatMap((f) => f.ext.map((e) => `.${e}`)).join(',');
const MAX_MB = 25;
const STEPS = [
  { key: 'extracting', label: 'Reading the file', detail: 'Finding the student comments' },
  { key: 'comments', label: 'Analyzing comments', detail: 'Sorting each comment into teaching topics and scoring it' },
  { key: 'summaries', label: 'Writing summaries', detail: 'Summarizing what students said about each topic' },
];

const extensionOf = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '');
const formatOf = (name) => FORMATS.find((f) => f.ext.includes(extensionOf(name)));
const sizeText = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

function checkFile(file) {
  if (!formatOf(file.name)) {
    const ext = extensionOf(file.name);
    return `${ext ? `This is a .${ext} file.` : 'This file has no type.'} Upload a PDF, Word, Excel or CSV file.`;
  }
  if (file.size > MAX_MB * 1024 * 1024) return `This file is ${sizeText(file.size)}. Files can be up to ${MAX_MB} MB.`;
  if (file.size === 0) return 'This file is empty. Choose the exported evaluation file.';
  return '';
}

function UploadIcon({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 22H8a5 5 0 0 1-.6-9.96A7 7 0 0 1 21 10.5h.5a5.5 5.5 0 0 1 1 10.9" />
      <path d="M16 26V15m0 0-4 4m4-4 4 4" />
    </svg>
  );
}

UploadIcon.propTypes = { className: PropTypes.string };

/** Empty drop zone, or the chosen file with Replace and Remove. */
function DropZone({ file, onPick, onRemove, disabled, invalid }) {
  const inputRef = useRef(null);
  const depth = useRef(0); // counts dragenter/dragleave so moving over child elements does not flicker
  const [dragging, setDragging] = useState(false);
  const open = () => { if (!disabled) inputRef.current?.click(); };

  const dragHandlers = {
    onDragEnter: (e) => { e.preventDefault(); if (disabled) return; depth.current += 1; setDragging(true); },
    onDragOver: (e) => { e.preventDefault(); },
    onDragLeave: (e) => { e.preventDefault(); depth.current = Math.max(0, depth.current - 1); if (depth.current === 0) setDragging(false); },
    onDrop: (e) => {
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      if (!disabled && e.dataTransfer.files?.[0]) onPick(e.dataTransfer.files[0]);
    },
  };

  const input = (
    <input ref={inputRef} type="file" accept={ACCEPTED} className="hidden"
           onChange={(e) => { if (e.target.files?.[0]) onPick(e.target.files[0]); e.target.value = ''; }} />
  );

  if (file) {
    const format = formatOf(file.name);
    return (
      <div {...dragHandlers}
           className={`flex animate-scale-in items-center gap-4 rounded-md border px-4 py-4 transition-colors duration-150 ${dragging ? 'border-accent bg-accent-tint' : 'border-line bg-page'}`}>
        <span className="flex h-12 w-11 shrink-0 items-center justify-center rounded border border-line bg-paper text-[0.65rem] font-semibold text-accent">
          {extensionOf(file.name).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-ink" title={file.name}>{file.name}</p>
          <p className="text-sm text-ink-muted">{format?.label} file, {sizeText(file.size)}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn-secondary px-3 py-1.5" onClick={open} disabled={disabled}>Replace</button>
          <button type="button" className="btn-secondary px-3 py-1.5" onClick={onRemove} disabled={disabled}>Remove</button>
        </div>
        {input}
      </div>
    );
  }

  return (
    <div
      {...dragHandlers}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label="Choose an evaluation file, or drop one here"
      onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
      className={`group relative flex flex-col items-center rounded-md border-2 border-dashed px-6 py-12 text-center transition-[border-color,background-color] duration-200 ${
        dragging ? 'border-accent bg-accent-tint' : invalid ? 'border-score-low/60 bg-page' : 'border-line-strong/70 bg-page hover:border-accent/60'} ${disabled ? 'opacity-60' : 'cursor-pointer'}`}
    >
      <span className={`flex h-14 w-14 items-center justify-center rounded-full bg-paper text-accent shadow-sm ring-1 ring-line transition-transform duration-200 ${dragging ? '-translate-y-1 scale-105' : 'group-hover:-translate-y-0.5'}`}>
        <UploadIcon className="h-7 w-7" />
      </span>
      {/* Phones cannot drag files, so small screens only offer choosing one */}
      <p className="mt-4 font-serif text-lg text-ink">
        {dragging ? 'Drop to upload' : <><span className="sm:hidden">Choose your evaluation file</span><span className="hidden sm:inline">Drag your evaluation file here</span></>}
      </p>
      <p className="mt-1 hidden text-sm text-ink-muted sm:block">or</p>
      <span className="btn-secondary pointer-events-none mt-3 sm:mt-2">Choose a file</span>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink-muted">
        {FORMATS.map((f) => <span key={f.label} className="rounded-sm border border-line bg-paper px-2 py-0.5 font-medium text-ink-soft">{f.label}</span>)}
        <span className="ml-1">up to {MAX_MB} MB</span>
      </div>
      {input}
    </div>
  );
}

DropZone.propTypes = { invalid: PropTypes.bool, file: PropTypes.object, onPick: PropTypes.func.isRequired, onRemove: PropTypes.func.isRequired, disabled: PropTypes.bool };

/** Three steps of an analysis, each done, running or waiting. */
function Progress({ job }) {
  const current = Math.max(0, STEPS.findIndex((s) => s.key === job.stage));
  const finished = job.status === 'complete';
  const percent = job.total ? Math.round((job.done / job.total) * 100) : null;
  return (
    <div className="card mt-6 animate-fade-up" aria-live="polite">
      <h2 className="section-title">Analyzing {job.fileName}</h2>
      <ol className="mt-5 space-y-4">
        {STEPS.map((step, i) => {
          const state = finished || i < current ? 'done' : i === current ? 'active' : 'waiting';
          return (
            <li key={step.key} className="flex gap-3">
              <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors duration-300 ${
                state === 'done' ? 'border-score-high bg-score-high text-paper'
                  : state === 'active' ? 'border-accent text-accent' : 'border-line text-ink-muted'}`}>
                {state === 'done' ? (
                  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5"><path d="m4 8.5 2.5 2.5L12 5.5" /></svg>
                ) : state === 'active' ? (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                ) : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${state === 'waiting' ? 'text-ink-muted' : 'text-ink'}`}>
                  {step.label}
                  <span className="sr-only">{state === 'done' ? ' (done)' : state === 'active' ? ' (in progress)' : ' (waiting)'}</span>
                </p>
                <p className="text-xs text-ink-muted">{step.detail}</p>
                {state === 'active' && step.key === 'comments' && (
                  <div className="mt-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line-soft">
                      <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${percent ?? 4}%` }} />
                    </div>
                    {job.total > 0 && <p className="num mt-1 text-xs text-ink-muted">{job.done} of {job.total} comments</p>}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-xs text-ink-muted">You can leave this page. The report will appear under My reports when it is ready.</p>
    </div>
  );
}

Progress.propTypes = { job: PropTypes.object.isRequired };

const keyName = (credits) => (credits.api_key_name ? `“${credits.api_key_name}”` : `Your ${credits.api_provider_name} key`);

/**
 * "Analysis uses": one choice for what runs and pays for this analysis. It lists lab credit, the professor's own
 * saved key (by nickname) and, for admins, the local Mac Studio model. Picking lab credit or the key is remembered
 * for the professor (the same switch as the credits chip); the local model is a one-off choice for this run.
 */
function AnalysisSource({ credits, isAdmin, model, onModel, onSwitch, disabled }) {
  const { changeModel } = useCredits();
  const [catalog, setCatalog] = useState([]);
  useEffect(() => { api('/models').then(setCatalog).catch(() => {}); }, []);
  if (!credits) return null;
  const keyModels = catalog.find((p) => p.provider === credits.api_provider)?.models || [];
  const labLeft = credits.remaining_usd !== null && credits.remaining_usd !== undefined;
  const options = [];
  if (credits.credit_mode !== 'own_key') {
    options.push({ value: 'lab', label: `Lab credit (OpenAI)${labLeft ? ` · ${formatMoney(credits.remaining_usd)} left` : ''}` });
  }
  if (credits.has_own_key) {
    options.push({ value: 'own', label: `${keyName(credits)} · ${credits.api_provider_name}` });
  }
  if (isAdmin) options.push({ value: 'local', label: 'Local model on the lab Mac Studio · free, admin only' });

  const value = model === 'local' ? 'local' : credits.funding;
  const change = async (next) => {
    if (next === 'local') { onModel('local'); return; }
    onModel('openai');
    if (next !== credits.funding) await onSwitch(next);
  };

  let help;
  if (value === 'local') help = 'Runs on the lab Mac Studio, which must be reachable from this computer. Free.';
  else if (value === 'own') help = `Runs on ${credits.api_model_label}, billed by ${credits.api_provider_name} to your own account (key ending ${credits.api_key_last4}). Lab credit is not used.`;
  else if (labLeft) help = `${formatMoney(credits.remaining_usd)} of your ${formatMoney(credits.yearly_cap_usd)} yearly lab credit is left. A typical file uses about $5.`;
  else help = "Uses the lab's AI credit.";

  if (credits.funding === 'own' && !credits.has_own_key && model !== 'local') {
    return (
      <p className="notice-info text-sm">
        Your account uses your own API key. <Link to="/account" className="link">Add one on the Account page</Link> to start.
      </p>
    );
  }

  const showModel = value === 'own' && keyModels.length > 1;
  return (
    <div>
      <div className={showModel ? 'grid gap-4 sm:grid-cols-[3fr_2fr]' : ''}>
        <div>
          <label className="label" htmlFor="source">Analysis uses</label>
          {options.length > 1 ? (
            <select id="source" className="input" value={value} onChange={(e) => change(e.target.value)} disabled={disabled}>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <p id="source" className="rounded-md border border-line bg-page px-3 py-2 text-sm text-ink">{options[0]?.label}</p>
          )}
        </div>
        {showModel && (
          <div>
            <label className="label" htmlFor="key-model">Model</label>
            <select id="key-model" className="input" value={credits.api_model} disabled={disabled}
                    onChange={(e) => changeModel(credits.api_provider, e.target.value)}>
              {keyModels.map((m) => <option key={m.model_id} value={m.model_id}>{m.label}</option>)}
            </select>
          </div>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-muted">
        {help}
        {!credits.has_own_key && credits.credit_mode !== 'own_key' && (
          <> You can also <Link to="/account" className="link">add your own API key</Link>.</>
        )}
      </p>
    </div>
  );
}

AnalysisSource.propTypes = {
  credits: PropTypes.object,
  isAdmin: PropTypes.bool,
  model: PropTypes.string.isRequired,
  onModel: PropTypes.func.isRequired,
  onSwitch: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
};

/** A titled card, the same as the sections on the Account page. */
function Section({ title, description, children }) {
  return (
    <section className="card">
      <h2 className="font-serif text-lg font-medium text-ink">{title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

Section.propTypes = { title: PropTypes.string.isRequired, description: PropTypes.string.isRequired, children: PropTypes.node };

export default function NewAnalysis() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [course, setCourse] = useState('');
  const [courseFromFile, setCourseFromFile] = useState(true);
  const [term, setTerm] = useState('');
  const [model, setModel] = useState('openai');
  const { credits, refresh: refreshCredits, switchFunding } = useCredits();
  const { refresh: refreshJobs } = useJobs();
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');

  // Coming back to this page: pick up an analysis that is still running on the server
  useEffect(() => {
    api('/analyses').then((jobs) => {
      const active = jobs.find((j) => ['queued', 'running'].includes(j.status));
      if (active) setJob((current) => current || { ...active, fileName: active.filename });
    }).catch(() => {});
  }, []);

  // The credit left changes once a run finishes
  useEffect(() => {
    if (job && ['complete', 'failed'].includes(job.status)) refreshCredits();
  }, [job?.status, refreshCredits]); // eslint-disable-line react-hooks/exhaustive-deps

  // Poll the running job until it finishes
  useEffect(() => {
    if (!job || ['complete', 'failed'].includes(job.status)) return undefined;
    const timer = setTimeout(async () => {
      try {
        const next = await api(`/analyses/${job.job_id}`);
        setJob((current) => ({ ...next, fileName: current.fileName }));
      } catch (err) {
        setError(err.message);
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [job]);

  useEffect(() => {
    if (job?.status === 'complete' && job.report_id) navigate(`/reports/${job.report_id}`);
  }, [job, navigate]);

  const pick = (picked) => {
    const problem = checkFile(picked);
    setFileError(problem);
    if (problem) return;
    setFile(picked);
    // Suggest a course name from the file name until the professor types their own
    if (!course || courseFromFile) { setCourse(picked.name.replace(/\.[^.]+$/, '')); setCourseFromFile(true); }
  };
  const remove = () => {
    setFile(null);
    setFileError('');
    if (courseFromFile) setCourse('');
  };

  const start = async (event) => {
    event.preventDefault();
    if (!file) return;
    setError('');
    const form = new FormData();
    form.append('file', file);
    form.append('model_choice', model);
    if (course) form.append('course', course);
    if (term) form.append('term', term);
    try {
      const { job_id: jobId } = await api('/analyses', { method: 'POST', form });
      setJob({ job_id: jobId, status: 'queued', done: 0, total: 0, fileName: file.name });
      refreshJobs(); // so the progress indicator follows the professor to other pages
    } catch (err) {
      setError(err.message);
    }
  };

  const running = Boolean(job) && !['complete', 'failed'].includes(job.status);
  const needsKey = model !== 'local' && credits?.funding === 'own' && !credits.has_own_key;

  return (
    <div className="page">
      <div>
        <h1 className="page-title">New analysis</h1>
        <p className="page-subtitle">Upload one course evaluation export. The comments are read, sorted into teaching topics and scored.</p>
      </div>

      <form onSubmit={start} className="mt-6 space-y-6">
        {error && <p className="notice-error animate-fade-in">{error}</p>}

        <Section title="Evaluation file" description="The export from your course evaluation system that holds the students' written comments.">
          <DropZone file={file} onPick={pick} onRemove={remove} disabled={running} invalid={Boolean(fileError)} />
          {fileError && <p className="mt-2 animate-fade-in text-sm text-score-low" role="alert">{fileError}</p>}
        </Section>

        <Section title="Report details" description="How the report is named in My reports.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="course">Course</label>
            <input id="course" className="input" value={course} placeholder="e.g. CHEM 110" disabled={running}
                   onChange={(e) => { setCourse(e.target.value); setCourseFromFile(false); }} />
            <p className="mt-1 text-xs text-ink-muted">Shown as the report title.</p>
          </div>
          <div>
            <label className="label" htmlFor="term">Term <span className="font-normal text-ink-muted">(optional)</span></label>
            <input id="term" className="input" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. Fall 2025" disabled={running} />
            <p className="mt-1 text-xs text-ink-muted">Used to line up terms on the Compare page.</p>
          </div>
        </div>
        </Section>

        <Section title="AI model" description="What reads and scores the comments, and what pays for it.">
          <AnalysisSource credits={credits} isAdmin={isAdmin} model={model} onModel={setModel} onSwitch={switchFunding} disabled={running} />
        </Section>

        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={!file || running || needsKey}>{running ? 'Analyzing…' : 'Start analysis'}</button>
          {needsKey ? (
            <Link to="/account" className="link text-sm">Add your API key first</Link>
          ) : !file && <span className="text-sm text-ink-muted">Choose a file to start.</span>}
        </div>
      </form>

      {job && job.status === 'failed' && <p className="notice-error mt-6 animate-fade-in">{job.error}</p>}
      {job && job.status !== 'failed' && <Progress job={job} />}
      {running && (
        <p className="mt-3 text-xs text-ink-muted">
          You can leave this page: the analysis keeps running, and the report appears in <Link to="/" className="link">My reports</Link> when it is ready.
        </p>
      )}
    </div>
  );
}
