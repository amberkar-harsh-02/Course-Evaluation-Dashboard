# Synthetic sample report

`synthetic_report.json` is a sample analysis report for a made-up course, "CHEM 101 General Chemistry (Fall 2026)".
**Every comment in it was invented for illustration.** None comes from a real course evaluation, so the file can be
shared freely. The same comments power the demo at https://otterlearning.org/courselens/demo.

The file uses the report format the analysis pipeline writes (`NLP/main.py`, see "Output format" in `NLP/README.md`):

- `overall_score`, `category_scores`, `topic_summaries`
- `categories`: one entry per teaching topic, each with its comments, rubric scores (1–5), evidence quotes and, for
  Pace, the direction counts
- `metadata`: counts and notes

It contains 51 comments across the twelve teaching topics plus "None of the above / Other".

## Open it in the faculty dashboard

The dashboard that faculty used in the study is the Professor Portal in `ProfessorPortal/frontend`. It reads the report
in the browser; nothing is uploaded.

```bash
cd ProfessorPortal/frontend
npm install
npm run dev
```

Open the address Vite prints (it ends in `/course-eval/`), go to the dashboard, choose **Load JSON File** (or drag the file onto the page) and pick
`samples/synthetic_report.json`. A hosted copy of the portal was available at https://secotterlab.org/course-eval/
during the study and may still be online.
