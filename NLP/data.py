TOPIC_DEFS = {
    "Course organization and structure": "The feedback relates to how the course is run, including time management, schedule, syllabus adherence, pacing, and overall structure.",
    "Pace": "The feedback discusses the speed of the course, whether it moved too fast, too slow, or was well-timed.",
    "Workload": "The feedback discusses the amount of work required, including homework volume, study hours, or credit balance.",
    "Student engagement and participation": "The feedback discusses how interactive the class was, student involvement, or whether the class was too lecture-heavy.",
    "Clarity of explanations": "The feedback relates to how well the instructor explained concepts, simplified complex topics, or answered questions.",
    "Effectiveness of assignments": "The feedback discusses the usefulness of tasks students had to complete, including labs, homework, projects, and practice problems.",
    "Classroom atmosphere": "The feedback discusses the vibe of the class, including whether it was welcoming, intimidating, fun, or supportive.",
    "Instructor's communication and availability": "The feedback relates to the instructor's responsiveness, office hours, email communication, and willingness to help outside of lecture.",
    "Inclusivity and sense of belonging": "The feedback discusses feeling welcomed, respected, or included by the instructor regardless of background.",
    "Assessment": "The feedback discusses exams, quizzes, midterms, finals, and how well they aligned with what was taught.",
    "Grading and feedback": "The feedback relates to grading fairness, harshness, partial credit, and whether the instructor left helpful comments on submitted work.",
    "Learning resources and materials": "The feedback discusses the usefulness of provided materials, including lecture slides, recordings, textbooks, handouts, and Wireshark/Mininet resources."
}

TOPIC_KEYS = [t for t in TOPIC_DEFS.keys()]

# Sample course-evaluation comments for the model experiments in NLP/experiments.
# These comments are invented for illustration; none comes from a real course evaluation.
FEEDBACK_LIST = [
    'The professor explained every concept with a worked example before moving on, which made stoichiometry much less scary.',
    'Lectures were clear and well organized, but the pace in the last three weeks was far too fast to keep up with.',
    'Weekly problem sets took a long time, but they were the best preparation for the exams.',
    'Office hours were always helpful and emails were answered within a day.',
    'The lab manual was confusing and sometimes contradicted what we were told in lecture.',
    'Clicker questions kept the class engaged and made me actually participate.',
    'Some midterm questions covered material we never practiced in homework or discussion.',
    'I felt comfortable asking questions in class, even basic ones.',
    'Lab report grading was inconsistent between TAs, so it was hard to know what they wanted.',
    'The lecture recordings saved me before every exam.',
    'Canvas was easy to navigate and every deadline was clearly posted.',
    'The pace was reasonable and I never felt rushed.',
    'There was too much homework for a four-unit class, especially in weeks with lab reports.',
    'Equilibrium was hard to follow; more examples would have helped.',
    'Group worksheets in class were the most useful part of the course.',
    'Exam feedback came back quickly and the posted answer keys explained the mistakes.',
    'The instructor made everyone feel welcome, including transfer students.',
    'The course started slowly and then rushed through kinetics at the end of the term.',
    'Practice exams were very similar to the real exams, which felt fair.',
    'Great class!',
    'No comments.',
    'I enjoy chemistry a lot more after taking this course.',
    'Thermodynamics was explained with everyday examples, which really helped it click.',
    'Homework due dates often overlapped with lab write-ups, so some weeks were overwhelming.',
    'Discussion sections with the TA were useful for working through the hardest problems.',
    'Slides were posted before lecture, so I could take notes directly on them.',
    'I wish there were more worked examples for the gas laws and partial pressures.',
    'The online homework gave instant feedback, which helped me fix my mistakes.',
    'The final exam was too long; most of us ran out of time.',
    'Labs',
    'Review weeks felt slow and repetitive.',
    'The professor stayed after class to answer questions almost every day.',
    'Announcements about exam rooms were sometimes posted the night before.',
    'Partial credit on exams was generous and fair.',
    'A few students dominated class discussions, which made it hard for others to speak up.',
    'Each unit built on the previous one, so the course felt well structured.',
    'The amount of reading was manageable.',
    'The exams matched what was taught in lecture and in the practice problems.',
    'Very approachable and patient, even when the same question was asked twice.',
    'Weekly quizzes kept me on track and showed me what to review.',
    'Examples in lecture reflected students from many different backgrounds.',
    'The demonstrations at the start of class made me curious about the topic.',
    'Grading criteria for the lab reports should be posted before the reports are due.',
    'The textbook was expensive and we barely used it; the lecture notes were enough.',
    'I appreciated that the instructor checked in about how we were doing during midterms.',
    'Sometimes the explanations skipped steps that were obvious to the professor but not to us.',
    'Lecture was mostly slides; more chances to work problems in class would help.',
    'The course was challenging but fair, and I learned a lot.',
    'Feedback on lab reports was detailed and showed exactly how to improve.',
    'The schedule changed several times and it was hard to know which version to follow.',
    'Exams were stressful because they were worth so much of the grade.',
    'The study guides before each exam were extremely helpful.',
    'The instructor responded to discussion board posts quickly, even on weekends.',
    'I felt like I could not keep up after the first midterm.',
    'The class atmosphere was relaxed and friendly, even in a large lecture hall.',
    'More practice problems with full solutions would make the homework more useful.',
    'Best professor I have had so far!',
    'The connection between lab experiments and lecture topics was not always clear.',
    'Regrade requests were handled quickly and fairly.',
    "The professor's enthusiasm for chemistry made the early morning lectures easier.",
]

SCORING_RUBRIC = {
    "Course organization and structure": {
        1: "The course organization and structure makes it hard to understand/learn.",
        2: "The course organization and structure has several issues and can be confusing at times.",
        3: "The course organization and structure was okay.",
        4: "The course organization and structure was clear and worked well.",
        5: "The course organization and structure was excellent and made the material easy to understand."
    },

    "Pace": {
        # Scores how appropriate the pace was (bad -> good). Whether it was too fast or too slow
        # is recorded separately as the comment's "direction".
        1: "The pace was a serious problem (far too fast or far too slow), making it very hard to keep up or stay engaged.",
        2: "The pace was clearly off (too fast or too slow) for much of the course.",
        3: "The pace was somewhat off at times but manageable.",
        4: "The pace was mostly appropriate, with minor rushed or slow moments.",
        5: "The pace was well suited to the material and easy to follow."
    },

    "Workload": {
        1: "The course workload is too much; it is a struggle to keep up.",
        2: "The workload was extremely light and did not feel meaningful.",
        3: "The course workload feels a bit too much.",
        4: "The course workload was a bit light and could have been more challenging.",
        5: "The course workload was manageable."
    },

    "Student engagement and participation": {
        1: "The course had no meaningful opportunities for students to engage.",
        2: "There were limited opportunities to engage, and it was hard to stay involved at times.",
        3: "The level of engagement was okay overall.",
        4: "The course provided good opportunities to stay engaged.",
        5: "The course was highly engaging and consistently kept students engaged."
    },

    "Clarity of explanations": {
        1: "Explanations did not make sense, were vague, and made it difficult to understand.",
        2: "Explanations were not always clear, making some parts hard to understand.",
        3: "Explanations were somewhat clear and helped with basic understanding, but required additional effort to fully grasp.",
        4: "Explanations were clear and generally easy to understand.",
        5: "Explanations were very clear, and no additional time was needed to understand."
    },

    "Effectiveness of assignments": {
        1: "Assignments had no impact on understanding or did not help with practice.",
        2: "Assignments were barely helpful and had little impact on understanding.",
        3: "Assignments were somewhat helpful and supported basic understanding.",
        4: "The assignments were helpful and supported understanding of the material.",
        5: "Assignments were very effective and greatly improved understanding and practice."
    },

    "Classroom atmosphere": {
        1: "The class atmosphere is unwelcoming and demotivating.",
        2: "The class atmosphere is somewhat uncomfortable and makes it harder to succeed.",
        3: "The class atmosphere is okay overall.",
        4: "The class atmosphere is welcoming and supports learning.",
        5: "The class atmosphere is very welcoming and creates a positive learning environment."
    },

    "Instructor's communication and availability": {
        1: "The instructor rarely or never responded and did not keep the class informed or was not available much.",
        2: "The instructor was slow or inconsistent in responding and did not always keep the class updated or had limited availability.",
        3: "The instructor communicated adequately and kept the class reasonably informed or the instructor was available at times.",
        4: "The instructor communicated clearly and responded in a timely manner or the instructor was available.",
        5: "The instructor communicated very clearly, responded promptly, and consistently kept the class well-informed or the instructor was highly available."
    },

    "Inclusivity and sense of belonging": {
        1: "The course environment felt exclusionary and unwelcoming to certain students.",
        2: "The course was somewhat inclusive, but some students may have felt left out or overlooked.",
        3: "The course was generally inclusive, but nothing stood out.",
        4: "The course was inclusive and respectful of different students.",
        5: "The course was highly inclusive and created a welcoming environment for all students."
    },

    "Assessment": {
        1: "Assessments were unclear, unfair, or did not reflect course content.",
        2: "Assessments had some issues with clarity or alignment with the material.",
        3: "Assessments were acceptable and generally reflected the material.",
        4: "Assessments were clear and aligned with the course material.",
        5: "Assessments were very clear, fair, and well-aligned with course objectives."
    },

    "Grading and feedback": {
        1: "Grading was inconsistent, or feedback was not provided or was not helpful.",
        2: "Feedback was limited, unclear, or not very helpful.",
        3: "Feedback was provided, but not especially helpful or detailed.",
        4: "Feedback was helpful and supported understanding.",
        5: "Feedback was detailed, timely, and significantly improved learning."
    },

    "Learning resources and materials": {
        1: "Learning materials were missing, unclear, or not useful.",
        2: "Learning materials were somewhat helpful but had noticeable issues or gaps.",
        3: "Learning materials were adequate and supported basic understanding.",
        4: "Learning materials were helpful and supported the understanding of the course.",
        5: "Learning materials were very helpful, clear, and enhanced learning significantly."
    }
}
