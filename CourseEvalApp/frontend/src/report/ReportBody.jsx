import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import { OTHER_LABEL } from './model';
import { CategoryChart, OverallGrade, TopicCards } from './Overview';
import TopicStats from './TopicStats';
import TopicModal from './TopicModal';
import CommentList from './CommentList';

function TopicPage({ topic, onBack, onSaveIgnored }) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);

  const start = () => {
    setSelected(new Set(topic.comments.filter((c) => c.ignored).map((c) => c.text)));
    setSelecting(true);
  };
  const toggle = (text) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(text)) next.delete(text); else next.add(text);
    return next;
  });
  const save = async () => {
    setSaving(true);
    try {
      await onSaveIgnored(topic.topic, selected);
      setSelecting(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <button type="button" className="link text-sm" onClick={onBack}>Back to overview</button>
      <section className="card space-y-6">
        <h2 className="font-serif text-2xl font-medium text-ink">{topic.topic}</h2>
        <TopicStats topic={topic} />
      </section>

      <section className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="section-title">Comments</h3>
          {!selecting ? (
            <button type="button" className="btn-secondary" onClick={start}>Ignore comments</button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-ink-soft">{selected.size} selected</span>
              <button type="button" className="btn-secondary" onClick={() => setSelecting(false)} disabled={saving}>Cancel</button>
              <button type="button" className="btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save and recalculate'}</button>
            </div>
          )}
        </div>
        {selecting && (
          <p className="notice-info mb-4">Tick the comments that should not count toward this topic&apos;s score, then save. They stay visible, marked as ignored.</p>
        )}
        <CommentList
          comments={topic.comments}
          selecting={selecting}
          selected={selected}
          onToggle={toggle}
          idPrefix="topic"
          emptyText="No comments were assigned to this topic."
        />
      </section>
    </div>
  );
}

TopicPage.propTypes = { topic: PropTypes.object.isRequired, onBack: PropTypes.func.isRequired, onSaveIgnored: PropTypes.func.isRequired };

/**
 * The body of a report: overview (grade, chart, topic cards, every comment) or, with ?topic=, one topic's page.
 * Used by the real report page and by the public demo, so both show exactly the same screens.
 */
export default function ReportBody({ view, onSaveIgnored }) {
  const [params, setParams] = useSearchParams();
  const [modalTopic, setModalTopic] = useState(null);
  const pageTopic = params.get('topic');

  // Opening a topic (from a card, the pop-up or the sidebar) replaces the page; start it at the top
  useEffect(() => { window.scrollTo(0, 0); setModalTopic(null); }, [pageTopic]);
  const openPage = useCallback((topic) => { setModalTopic(null); setParams({ topic }); window.scrollTo(0, 0); }, [setParams]);
  const closeModal = useCallback(() => setModalTopic(null), []);

  const topicForPage = view.topics.find((t) => t.topic === pageTopic);
  const topicForModal = view.topics.find((t) => t.topic === modalTopic);
  const commentRows = view.allComments.map((c) => {
    const scores = Object.values(c.scores);
    return {
      text: c.text,
      question: c.question,
      topics: c.topics.filter((t) => t !== OTHER_LABEL),
      scores: c.scores,
      score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      ignored: false,
    };
  });

  return (
    <>
      {topicForPage ? (
        <TopicPage topic={topicForPage} onBack={() => setParams({})} onSaveIgnored={onSaveIgnored} />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <OverallGrade score={view.overall} comments={view.commentsAnalyzed} scoredTopics={view.topics.filter((t) => t.scored > 0).length} />
            <CategoryChart topics={view.topics} onSelect={setModalTopic} />
          </div>

          <TopicCards topics={view.topics} onSelect={setModalTopic} />

          <section aria-labelledby="comments-title">
            <h2 id="comments-title" className="section-title">Analyzed comments</h2>
            <p className="mt-1 mb-4 text-sm text-ink-muted">
              Every student comment once. With a topic selected, the score shown is the score for that topic.
            </p>
            <CommentList comments={commentRows} topicOptions={view.topics.map((t) => t.topic)} idPrefix="all" emptyText="This report has no comments." />
          </section>

          {view.notes.length > 0 && (
            <details className="text-sm text-ink-muted">
              <summary className="cursor-pointer text-ink-soft">Notes on this analysis ({view.notes.length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">{view.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </details>
          )}
        </>
      )}

      {topicForModal && <TopicModal topic={topicForModal} onClose={closeModal} onOpenPage={() => openPage(topicForModal.topic)} />}
    </>
  );
}

ReportBody.propTypes = { view: PropTypes.object.isRequired, onSaveIgnored: PropTypes.func.isRequired };
