import { Link } from 'react-router-dom';
import PropTypes from 'prop-types';
import PublicHeader from '../components/PublicHeader';
import { useAuth } from '../auth';

// Screenshots of this site with the demo's made-up data (src/assets/welcome). Missing files are skipped.
const SHOTS = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/welcome/*.png', { eager: true, import: 'default' }))
    .map(([path, url]) => [path.split('/').pop().replace('.png', ''), url]),
);

const STEPS = [
  { title: 'Upload your evaluation export', body: 'The PDF, Excel, CSV or Word file your campus survey system produces for a course. Nothing to reformat.' },
  { title: 'Every comment is read and scored', body: 'Each student comment is sorted into twelve teaching topics, such as pace, clarity and assessment, and scored from 1 to 5 against a rubric for that topic.' },
  { title: 'Explore what students said', body: 'See which topics stand out, read the comments behind every score, leave out comments that do not apply, and compare terms of the same course.' },
];

const VIEWS = [
  { shot: 'overview', title: 'The whole course at a glance', body: 'An overall grade, a chart of every topic and a card per topic with the number of comments behind it.' },
  { shot: 'topic', title: 'One topic in depth', body: 'The spread of scores, a short written summary of the themes, and every comment on that topic.' },
  { shot: 'comments', title: 'The comments themselves', body: 'Search all comments, filter them by topic or score, and read the highest and lowest rated first.' },
  { shot: 'compare', title: 'Change across terms', body: 'Put two or more reports of the same course side by side to see which topics moved.' },
];

function Shot({ name, alt, className = '' }) {
  if (!SHOTS[name]) return null;
  return (
    <figure className={`overflow-hidden rounded-md border border-line bg-paper shadow-sm ${className}`}>
      <img src={SHOTS[name]} alt={alt} loading="lazy" className="block w-full" />
    </figure>
  );
}

Shot.propTypes = { name: PropTypes.string.isRequired, alt: PropTypes.string.isRequired, className: PropTypes.string };

export default function Welcome() {
  const { user } = useAuth();
  const actions = (
    <div className="flex flex-wrap gap-3">
      <Link to="/demo" className="btn-primary">Try the demo</Link>
      {user ? (
        <Link to="/" className="btn-secondary">Go to My reports</Link>
      ) : (
        <>
          <Link to="/register" className="btn-secondary">Request access</Link>
          <Link to="/login" className="btn-secondary">Sign in</Link>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-page">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-5 sm:px-8">
        {/* Hero: what it is, in the instructor's words, with the overview beside it */}
        <section className="grid items-center gap-10 py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:py-20">
          <div className="animate-fade-up">
            <h1 className="font-serif text-4xl font-medium leading-tight text-ink sm:text-5xl">
              Read hundreds of course evaluation comments in minutes.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">
              CourseLens sorts your students&apos; open-ended comments into teaching topics, scores each topic, and keeps
              every comment one click away, so you can see what is working and what to change.
            </p>
            <div className="mt-8">{actions}</div>
            <p className="mt-4 text-sm text-ink-muted">The demo uses a made-up course. No account needed.</p>
          </div>
          <Shot name="overview" alt="A CourseLens report: the overall grade, a bar chart of twelve topics and topic cards" className="lg:translate-x-4" />
        </section>

        {/* How it works: a real sequence, so it is numbered */}
        <section className="border-t border-line py-14" aria-labelledby="how-title">
          <h2 id="how-title" className="font-serif text-2xl font-medium text-ink">How it works</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-accent font-serif text-lg text-accent">{i + 1}</span>
                <div>
                  <h3 className="font-medium text-ink">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* What the report looks like */}
        <section className="border-t border-line py-14" aria-labelledby="see-title">
          <h2 id="see-title" className="font-serif text-2xl font-medium text-ink">What you will see</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">Screenshots of CourseLens with made-up data.</p>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            {VIEWS.filter((v) => SHOTS[v.shot]).map((v) => (
              <div key={v.shot}>
                <Shot name={v.shot} alt={v.title} />
                <h3 className="mt-4 font-medium text-ink">{v.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">{v.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Trust and access */}
        <section className="grid gap-10 border-t border-line py-14 md:grid-cols-2" aria-labelledby="who-title">
          <div>
            <h2 id="who-title" className="font-serif text-2xl font-medium text-ink">Who can use it</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              CourseLens is built at California State University, Monterey Bay for instructors of large courses.
              Request an account with your university email; an administrator approves it, and you can start
              uploading right away.
            </p>
          </div>
          <div>
            <h2 className="font-serif text-2xl font-medium text-ink">Your data</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              Each report is visible only to the account that created it. Comments are sent to an AI model only to be
              analyzed. The scores are a starting point for your own reading, not a verdict on your teaching: every
              number links back to the comments behind it.
            </p>
          </div>
        </section>

        <section className="mb-16 rounded-md border border-line bg-paper px-6 py-10 text-center sm:px-10">
          <h2 className="font-serif text-2xl font-medium text-ink">See it on a sample course</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-ink-soft">Open the demo report, click through the topics and comments, then request access when you are ready.</p>
          <div className="mt-6 flex justify-center">{actions}</div>
        </section>
      </main>
    </div>
  );
}
