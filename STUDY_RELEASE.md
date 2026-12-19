# Study release (v0.9-study)

This release preserves the text extraction, analysis pipeline and faculty dashboard described in the Methods section of
the manuscript. It is the code as it stood on October 7, 2026, the earliest complete snapshot in version control. The
faculty evaluation ran in August and September 2026, so small interface changes made before October 7 may be included.

## What differs from the original files

- **Student comments were replaced.** The sample comments in `NLP/data.py`, the comment examples in
  `OCR/train_model.py` and one example in two experiment prompts are now invented. Three dashboard help screenshots were
  retaken with the synthetic report.
- **The comment filter was retrained** on the invented examples (`OCR/*.pkl`). It can keep or drop a few lines
  differently from the filter used in the study, so extraction results may not match the study exactly.
- **Private details were removed:** a default test account, a lab network address, and links to the study's shared
  folders and questionnaire. The servers listen on this computer only.

The topic definitions, scoring rubrics, prompts, confidence thresholds and scoring rules are unchanged, apart from the
one example noted above.

## What is not included

The course evaluations, the generated reports and the two human-coded example files (`NLP/HUMAN_*.csv`) contain student
comments and are not published. Without the human-coded files the pipeline still runs, but without retrieved examples in
its prompts, so its topic assignments and scores will differ from the study's.

## Try the dashboard

`samples/synthetic_report.json` holds 51 invented comments for a made-up course.

```bash
cd ProfessorPortal/frontend
npm install
npm run dev
```

Open the address Vite prints (it ends in `/course-eval/`), go to **Dashboard**, choose **Load JSON File** and pick the
sample. The file is read in the browser and is not uploaded.

Later versions changed the pipeline substantially. See the repository's main branch for the current code.
