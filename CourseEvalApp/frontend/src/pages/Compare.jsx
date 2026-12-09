import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PropTypes from 'prop-types';
import { api } from '../api';
import { CHART_COLORS, useTheme } from '../theme';

const label = (report) => report.term || report.course;
const fmt = (value) => (value === null || value === undefined ? '—' : value.toFixed(2));

function Change({ value, muted = false }) {
  if (value === null || value === undefined) return <span className="text-ink-muted">—</span>;
  const tone = muted ? 'text-ink-muted' : value > 0 ? 'text-score-high' : value < 0 ? 'text-score-low' : 'text-ink-muted';
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±';
  return <span className={`tabular-nums font-medium ${tone}`}>{sign}{Math.abs(value).toFixed(2)}</span>;
}

Change.propTypes = { value: PropTypes.number, muted: PropTypes.bool };

// Indexes of the highest value in a row; none when fewer than two values exist or all are equal
function highestIn(values) {
  const known = values.filter((v) => v !== null && v !== undefined);
  if (known.length < 2) return new Set();
  const max = Math.max(...known);
  if (known.every((v) => v === max)) return new Set();
  return new Set(values.flatMap((v, i) => (v === max ? [i] : [])));
}


export default function Compare() {
  const [params] = useSearchParams();
  const ids = params.get('ids') || '';
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [chartTopics, setChartTopics] = useState([]);
  const { theme } = useTheme();
  const colors = CHART_COLORS[theme];

  useEffect(() => {
    setData(null);
    api(`/compare?ids=${encodeURIComponent(ids)}`)
      .then((result) => {
        setData(result);
        // Start the chart with the topics that changed the most
        const moved = [...result.improved, ...result.declined].map((item) => item.topic);
        setChartTopics(moved.slice(0, 3));
      })
      .catch((err) => setError(err.message));
  }, [ids]);

  if (error) {
    return (
      <div className="page">
        <p className="notice-error">{error}</p>
        <Link to="/" className="btn-secondary mt-4">Back to my reports</Link>
      </div>
    );
  }
  if (!data) return <div className="page text-sm text-ink-muted">Loading comparison…</div>;

  const { reports } = data;
  const chartRows = reports.map((report, index) => {
    const row = { name: label(report), Overall: report.overall_score };
    data.topics.forEach((topic) => {
      if (chartTopics.includes(topic.topic)) row[topic.topic] = topic.cells[index]?.average_score ?? null;
    });
    return row;
  });
  const hasPace = reports.some((r) => r.pace_directions);
  // A single first-to-last change only reads clearly for two reports; with more, the trend chart shows the path
  const twoReports = reports.length === 2;
  const overallHigh = highestIn(reports.map((r) => r.overall_score));
  const toggleTopic = (topic) => setChartTopics((current) => (
    current.includes(topic) ? current.filter((t) => t !== topic) : [...current, topic].slice(-5)
  ));

  return (
    <div className="page max-w-6xl space-y-6">
      <div>
        <Link to="/" className="link text-sm">My reports</Link>
        <h1 className="page-title mt-2">Compare reports</h1>
        <p className="page-subtitle">
          {reports.map((r) => `${r.course}${r.term ? ` (${r.term})` : ''}`).join(' → ')}
        </p>
      </div>

      {data.warnings.length > 0 && (
        <div className="notice-info space-y-1">
          {data.warnings.map((warning) => <p key={warning}>{warning}</p>)}
        </div>
      )}

      {/* Headline numbers */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-sm text-ink-muted">Overall score, {label(reports[0])} → {label(reports[reports.length - 1])}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {fmt(reports[0].overall_score)} → {fmt(reports[reports.length - 1].overall_score)}
          </p>
          <p className="mt-1 text-sm"><Change value={data.overall_change} /> on a 1–5 scale</p>
        </div>
        <div className="card">
          <p className="text-sm font-medium text-ink-soft">Most improved</p>
          {data.improved.length === 0 ? <p className="mt-2 text-sm text-ink-muted">No clear improvement.</p> : (
            <ul className="mt-2 space-y-1 text-sm">
              {data.improved.map((item) => (
                <li key={item.topic} className="flex justify-between gap-3"><span>{item.topic}</span><Change value={item.change} /></li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <p className="text-sm font-medium text-ink-soft">Most declined</p>
          {data.declined.length === 0 ? <p className="mt-2 text-sm text-ink-muted">No clear decline.</p> : (
            <ul className="mt-2 space-y-1 text-sm">
              {data.declined.map((item) => (
                <li key={item.topic} className="flex justify-between gap-3"><span>{item.topic}</span><Change value={item.change} /></li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Trend chart */}
      <section className="card">
        <h2 className="font-serif text-lg font-medium text-ink">Trend</h2>
        <p className="mt-1 text-sm text-ink-muted">Overall score, plus the topics you tick in the table below (up to five).</p>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartRows} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={colors.grid} />
              <XAxis dataKey="name" stroke={colors.axis} fontSize={12} />
              <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} stroke={colors.axis} fontSize={12} />
              <Tooltip formatter={(value) => (value == null ? '—' : Number(value).toFixed(2))} contentStyle={{ background: colors.paper, borderColor: colors.grid, color: colors.ink }} labelStyle={{ color: colors.ink }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="Overall" stroke={colors.ink} strokeWidth={2.5} dot={{ r: 4 }} connectNulls isAnimationActive={false} />
              {chartTopics.map((topic, i) => (
                <Line key={topic} type="monotone" dataKey={topic} stroke={colors.series[i % colors.series.length]} strokeWidth={1.75} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Topic table */}
      <section className="card overflow-x-auto p-0">
        <div className="px-6 pt-5">
          <h2 className="font-serif text-lg font-medium text-ink">Scores by topic</h2>
          <p className="mt-1 text-sm text-ink-muted">Average rubric score (1–5). The highest score in each row is in bold. * means fewer than 5 scored comments.</p>
        </div>
        <table className="table mt-3">
          <thead>
            <tr>
              <th className="w-10"><span className="sr-only">Show in chart</span></th>
              <th>Topic</th>
              {reports.map((r) => <th key={r.id} className="text-right">{label(r)}</th>)}
              {twoReports && <th className="text-right">Change</th>}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-page">
              <td />
              <td className="font-medium">Overall</td>
              {reports.map((r, i) => (
                <td key={r.id} className={`text-right tabular-nums ${overallHigh.has(i) ? 'font-semibold text-ink' : ''}`}>{fmt(r.overall_score)}</td>
              ))}
              {twoReports && <td className="text-right"><Change value={data.overall_change} /></td>}
            </tr>
            {data.topics.map((row) => {
              const high = highestIn(row.cells.map((cell) => cell?.average_score));
              return (
              <tr key={row.topic}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Show ${row.topic} in chart`}
                    className="h-4 w-4 accent-accent"
                    checked={chartTopics.includes(row.topic)}
                    onChange={() => toggleTopic(row.topic)}
                  />
                </td>
                <td>{row.topic}</td>
                {row.cells.map((cell, i) => (
                  <td key={reports[i].id} className={`text-right tabular-nums ${high.has(i) ? 'font-semibold text-ink' : ''}`}
                      title={cell ? `${cell.scored_comments} scored comments` : 'Not in this report'}>
                    {fmt(cell?.average_score)}
                    {cell?.low_sample && cell.average_score != null && <sup className="ml-0.5 text-ink-muted" aria-label="fewer than 5 scored comments">*</sup>}
                  </td>
                ))}
                {twoReports && <td className="text-right"><Change value={row.change} muted={!row.change_is_reliable} /></td>}
              </tr>
              );
            })}
            {reports.some((r) => r.general_sentiment != null) && (
              <tr>
                <td />
                <td className="text-ink-soft">General praise or criticism (no specific topic)</td>
                {reports.map((r) => <td key={r.id} className="text-right tabular-nums text-ink-soft">{fmt(r.general_sentiment)}</td>)}
                {twoReports && <td />}
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {hasPace && (
        <section className="card overflow-x-auto p-0">
          <div className="px-6 pt-5">
            <h2 className="font-serif text-lg font-medium text-ink">Pace: what students said</h2>
          </div>
          <table className="table mt-3">
            <thead>
              <tr>
                <th>Comments saying the pace was…</th>
                {reports.map((r) => <th key={r.id} className="text-right">{label(r)}</th>)}
              </tr>
            </thead>
            <tbody>
              {[['too_fast', 'Too fast'], ['too_slow', 'Too slow'], ['appropriate', 'About right']].map(([key, name]) => (
                <tr key={key}>
                  <td>{name}</td>
                  {reports.map((r) => <td key={r.id} className="text-right tabular-nums">{r.pace_directions ? r.pace_directions[key] ?? 0 : '—'}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {data.ratings.length > 0 && (
        <section className="card overflow-x-auto p-0">
          <div className="px-6 pt-5">
            <h2 className="font-serif text-lg font-medium text-ink">Survey rating questions</h2>
            <p className="mt-1 text-sm text-ink-muted">Average answers to the multiple-choice questions found in both files (scale as in the original survey).</p>
          </div>
          <table className="table mt-3">
            <thead>
              <tr>
                <th>Question</th>
                {reports.map((r) => <th key={r.id} className="text-right">{label(r)}</th>)}
                {twoReports && <th className="text-right">Change</th>}
              </tr>
            </thead>
            <tbody>
              {data.ratings.map((row) => {
                const high = highestIn(row.means);
                return (
                  <tr key={row.question}>
                    <td className="max-w-md">{row.question}</td>
                    {row.means.map((mean, i) => (
                      <td key={reports[i].id} className={`text-right tabular-nums ${high.has(i) ? 'font-semibold text-ink' : ''}`}>{fmt(mean)}</td>
                    ))}
                    {twoReports && <td className="text-right"><Change value={row.change} /></td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
