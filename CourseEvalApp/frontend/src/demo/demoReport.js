// A made-up report for the public demo. Every comment below was written for the demo; none comes from a real
// course evaluation. The report has the same shape as the pipeline's output, and recalculate() fills in the topic
// averages, scored counts and overall score with the same rules the pipeline uses.
import { OTHER_LABEL, recalculate } from '../report/model';

const ORG = 'Course organization and structure';
const PACE = 'Pace';
const WORK = 'Workload';
const ENG = 'Student engagement and participation';
const CLAR = 'Clarity of explanations';
const ASSN = 'Effectiveness of assignments';
const ATM = 'Classroom atmosphere';
const COMM = "Instructor's communication and availability";
const INCL = 'Inclusivity and sense of belonging';
const ASSESS = 'Assessment';
const GRADE = 'Grading and feedback';
const RES = 'Learning resources and materials';
const TOPICS = [ORG, PACE, WORK, ENG, CLAR, ASSN, ATM, COMM, INCL, ASSESS, GRADE, RES];

const HELPED = 'What did the instructor do that most helped your learning?';
const IMPROVE = 'What could be improved in this course?';
const OTHER_Q = 'Any other comments?';

// [comment, survey question, { topic: [score or null, evidence quote, pace direction] }]
const COMMENTS = [
  ['The lectures were clear and she always worked an example before moving on.', HELPED, { [CLAR]: [5, 'always worked an example before moving on'] }],
  ["Stoichiometry lectures went way too fast; I couldn't keep up after week 4.", IMPROVE, { [PACE]: [2, 'went way too fast', 'too_fast'] }],
  ['Weekly problem sets were long, but they really prepared me for the exams.', HELPED, { [WORK]: [3, 'Weekly problem sets were long'], [ASSN]: [5, 'really prepared me for the exams'], [ASSESS]: [4, 'prepared me for the exams'] }],
  ['Office hours were really helpful and she answered emails within a day.', HELPED, { [COMM]: [5, 'answered emails within a day'] }],
  ['The lab manual was confusing, and some instructions contradicted the lecture slides.', IMPROVE, { [RES]: [2, 'The lab manual was confusing'], [ORG]: [2, 'instructions contradicted the lecture slides'] }],
  ['Clicker questions kept me awake and made me participate.', HELPED, { [ENG]: [5, 'made me participate'] }],
  ['The midterms had questions on things we never practiced.', IMPROVE, { [ASSESS]: [2, 'questions on things we never practiced'] }],
  ['I felt comfortable asking questions even when they seemed basic.', HELPED, { [ATM]: [5, 'felt comfortable asking questions'], [INCL]: [4, 'even when they seemed basic'] }],
  ['Grading on the lab reports was inconsistent between TAs.', IMPROVE, { [GRADE]: [2, 'inconsistent between TAs'] }],
  ['The posted lecture recordings saved me before every exam.', HELPED, { [RES]: [5, 'posted lecture recordings saved me'] }],
  ['Canvas was well organized and deadlines were always clear.', HELPED, { [ORG]: [5, 'deadlines were always clear'] }],
  ['The pace was fine for me; I never felt rushed.', HELPED, { [PACE]: [5, 'never felt rushed', 'appropriate'] }],
  ['Too much homework for a four-unit class.', IMPROVE, { [WORK]: [2, 'Too much homework'] }],
  ['The explanations of equilibrium were hard to follow.', IMPROVE, { [CLAR]: [2, 'hard to follow'] }],
  ['The group worksheets in class were the best part.', HELPED, { [ENG]: [5, 'group worksheets in class'], [ASSN]: [5, 'were the best part'] }],
  ['Exam feedback came back quickly and the answer keys helped.', HELPED, { [GRADE]: [4, 'came back quickly'] }],
  ['She made everyone feel welcome, including transfer students.', HELPED, { [INCL]: [5, 'including transfer students'], [ATM]: [5, 'made everyone feel welcome'] }],
  ['Lectures moved slowly at the start of the term and then rushed at the end.', IMPROVE, { [PACE]: [2, 'rushed at the end', 'too_fast'], [ORG]: [3, 'slowly at the start of the term'] }],
  ['The practice exams were very similar to the real ones, which felt fair.', HELPED, { [ASSESS]: [5, 'very similar to the real ones'], [RES]: [4, 'The practice exams'] }],
  ['Great class!', OTHER_Q, null],
  ['No comments.', OTHER_Q, null],
  ['I like chemistry a lot more after this course.', OTHER_Q, null],
  ['She explained thermodynamics with everyday examples, which helped a lot.', HELPED, { [CLAR]: [5, 'everyday examples'] }],
  ['Homework due dates sometimes overlapped with lab reports.', IMPROVE, { [WORK]: [2, 'overlapped with lab reports'], [ORG]: [3, 'due dates sometimes overlapped'] }],
  ['The TA discussion sections were useful for going over hard problems.', HELPED, { [RES]: [4, 'TA discussion sections were useful'], [ENG]: [4, 'going over hard problems'] }],
  ['Lecture slides were posted before class, so I could take notes on them.', HELPED, { [RES]: [5, 'posted before class'] }],
  ['I wish there were more worked examples for the gas laws.', IMPROVE, { [CLAR]: [3, 'more worked examples'], [RES]: [3, 'more worked examples for the gas laws'] }],
  ['The online homework gave instant feedback, which helped me fix mistakes.', HELPED, { [ASSN]: [5, 'helped me fix mistakes'], [GRADE]: [4, 'gave instant feedback'] }],
  ['The final exam was long and I ran out of time.', IMPROVE, { [ASSESS]: [2, 'ran out of time'] }],
  ['Labs', HELPED, { [ASSN]: [null, 'Labs'] }],
  ['The pace was a bit slow during the review weeks.', IMPROVE, { [PACE]: [3, 'a bit slow during the review weeks', 'too_slow'] }],
  ['Always available after class to talk through problems.', HELPED, { [COMM]: [5, 'Always available after class'] }],
  ['Announcements about exam rooms were sometimes posted late.', IMPROVE, { [COMM]: [2, 'sometimes posted late'] }],
  ['Partial credit on exams was generous and fair.', HELPED, { [GRADE]: [5, 'generous and fair'] }],
  ['Class discussions were dominated by a few students.', IMPROVE, { [ENG]: [2, 'dominated by a few students'], [INCL]: [3, 'dominated by a few students'] }],
  ['The course was well structured; each unit built on the last.', HELPED, { [ORG]: [5, 'each unit built on the last'] }],
  ['The amount of reading was manageable.', HELPED, { [WORK]: [4, 'manageable'] }],
  ['The exams matched what was taught in lecture.', HELPED, { [ASSESS]: [5, 'matched what was taught'] }],
  ['A very approachable and patient professor.', HELPED, { [COMM]: [4, 'approachable'], [ATM]: [5, 'patient professor'] }],
  ['Weekly quizzes helped me stay on track.', HELPED, { [ASSESS]: [4, 'Weekly quizzes'], [ASSN]: [4, 'helped me stay on track'] }],
  ['She used examples that reflected students from different backgrounds.', HELPED, { [INCL]: [5, 'students from different backgrounds'] }],
  ['The demonstrations at the start of class made me curious about the topic.', HELPED, { [ENG]: [5, 'made me curious'], [ATM]: [4, 'demonstrations at the start of class'] }],  ['We rushed through kinetics in the last two weeks.', IMPROVE, { [PACE]: [2, 'rushed through kinetics', 'too_fast'] }],
  ['The pace was about right for most of the term.', HELPED, { [PACE]: [4, 'about right for most of the term', 'appropriate'] }],
  ['Some weeks the workload was heavy, especially around midterms.', IMPROVE, { [WORK]: [2, 'the workload was heavy'] }],
  ['The workload was fair for the number of units.', HELPED, { [WORK]: [4, 'fair for the number of units'] }],
  ["Her explanations of molecular geometry were the clearest I've had.", HELPED, { [CLAR]: [5, "the clearest I've had"] }],
  ['The lab write-ups taught me how to explain my results.', HELPED, { [ASSN]: [4, 'taught me how to explain my results'] }],
  ['The class felt relaxed and friendly, even in a big lecture hall.', HELPED, { [ATM]: [5, 'relaxed and friendly'] }],
  ['She replied to discussion posts quickly.', HELPED, { [COMM]: [5, 'replied to discussion posts quickly'] }],
  ['Regrade requests were handled quickly and fairly.', HELPED, { [GRADE]: [4, 'handled quickly and fairly'] }],
];

const SUMMARIES = {
  [ORG]: 'Comments praise the clear Canvas setup and the way units build on each other, while some point to overlapping due dates and instructions that did not match the slides.',
  [PACE]: 'Most pace concerns are about the stoichiometry weeks and a rushed end of term with kinetics; others found the pace about right, and a few found the review weeks slow.',
  [WORK]: 'Students describe the weekly problem sets as long but useful, with some saying the homework load was too heavy alongside lab reports.',
  [ENG]: 'Clicker questions, group worksheets and class demonstrations kept students involved, though some felt a few students dominated discussions.',
  [CLAR]: 'Worked examples and everyday analogies are praised; equilibrium and the gas laws are named as harder to follow.',
  [ASSN]: 'Problem sets, worksheets, quizzes and the online homework are seen as good preparation for the exams.',
  [ATM]: 'Students felt comfortable asking questions and describe the class as welcoming and patient.',
  [COMM]: 'Office hours, fast email replies and time after class are appreciated; exam-room announcements sometimes came late.',
  [INCL]: 'Comments mention a welcoming class for transfer students and inclusive examples, with one concern about who speaks in discussions.',
  [ASSESS]: 'Exams and practice exams are generally seen as fair and aligned with lectures, but some midterm questions and the length of the final are criticized.',
  [GRADE]: 'Quick exam feedback and fair partial credit are praised, while lab report grading varied between TAs.',
  [RES]: 'Lecture recordings, slides and the practice exams are valued; the lab manual is described as confusing.',
};

function build() {
  const byTopic = Object.fromEntries([...TOPICS, OTHER_LABEL].map((t) => [t, []]));
  const directions = { too_fast: 0, too_slow: 0, appropriate: 0 };
  COMMENTS.forEach(([feedback, question, topics]) => {
    if (!topics) {
      byTopic[OTHER_LABEL].push({ feedback, question, score: '', sentiment: '', reasoning: 'Generic comment; no rubric score.' });
      return;
    }
    Object.entries(topics).forEach(([topic, [score, evidence, direction]]) => {
      const sentiment = score === null ? 'neutral' : score >= 4 ? 'positive' : score <= 2 ? 'negative' : 'neutral';
      if (direction) directions[direction] += 1;
      byTopic[topic].push({
        feedback, question, score: score ?? '', sentiment, confidence: 0.85, evidence_quote: evidence,
        reasoning: '', ...(direction ? { direction } : {}),
      });
    });
  });
  const categories = [...TOPICS, OTHER_LABEL].map((topic) => ({
    topic,
    average_score: null,
    comment_count: byTopic[topic].length,
    scored_comment_count: 0,
    reliability: '',
    comments: byTopic[topic],
    ...(topic === PACE ? { direction_counts: directions } : {}),
  }));
  return recalculate({
    course_id: 'demo',
    overall_score: null,
    category_scores: TOPICS.map((topic) => ({ category: topic, average_score: null, comment_count: byTopic[topic].length })),
    topic_summaries: [
      ...TOPICS.map((topic) => ({ topic, summary: SUMMARIES[topic] })),
      { topic: OTHER_LABEL, summary: 'General remarks without a specific teaching topic.' },
    ],
    categories,
    metadata: {
      processed_comments: COMMENTS.length,
      warnings: ['This is a demo report. All comments were written for the demo and do not come from a real course.'],
    },
  });
}

export const DEMO_COURSE = 'CHEM 101 General Chemistry';
export const DEMO_TERM = 'Fall 2026';
export const demoReport = build();
