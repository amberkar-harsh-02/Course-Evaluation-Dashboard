"""Survey category labels are context, not student text; Claude requests are valid; failed runs fail loudly."""
import json

import pytest

import main
import settings

Q = "Please describe specific examples in each of the following categories that were particularly effective in helping you learn"
MATERIALS = "Class materials (e.g., textbooks, handouts, readings, videos, web resources)"


def prepare(raw):
    items, _duplicates, _guarded = main.prepare_comment_items(raw, dedupe_exact_comments=True)
    return items


def test_repeated_category_labels_move_into_the_question_context():
    items = prepare([
        {"text": "Class assignments: Labs", "question": Q},
        {"text": "Class assignments: Programming assignments", "question": Q},
        {"text": f"{MATERIALS}: very effective", "question": Q},
    ])
    assert [i["text"] for i in items] == ["Labs", "Programming assignments", "very effective"]
    assert items[0]["question"] == f"{Q} | Category: Class assignments"
    assert items[2]["subquestion"] == MATERIALS  # an "(e.g. ...)" label splits even when it appears once


def test_ordinary_answers_with_a_colon_stay_whole():
    items = prepare([
        {"text": "Usually ahead of schedule", "question": "Comments:"},
        {"text": "Note: the exams were hard", "question": "Comments:"},
        {"text": "I liked one thing: the labs were well organized and fun.", "question": "Comments:"},
    ])
    assert [i["text"] for i in items] == ["Usually ahead of schedule", "Note: the exams were hard",
                                          "I liked one thing: the labs were well organized and fun."]
    assert all("subquestion" not in i for i in items)


def test_the_same_answer_under_two_categories_is_not_a_duplicate():
    items = prepare([
        {"text": "Class assignments: very effective", "question": Q},
        {"text": f"{MATERIALS}: very effective", "question": Q},
        {"text": "Class assignments: Labs", "question": Q},
    ])
    assert len(items) == 3


def test_the_label_reaches_the_prompt_only_as_context_and_cannot_be_evidence(monkeypatch):
    sent = []
    answer = {"topics": [
        {"topic": "Student engagement and participation", "score": 5, "confidence": 0.9,
         "evidence_quote": "discussions, group activities", "reasoning": "r", "direction": None},
        {"topic": "Learning resources and materials", "score": 5, "confidence": 0.9,
         "evidence_quote": "very effective", "reasoning": "r", "direction": None},
    ], "general_sentiment_score": None}

    def fake(prompt, **kw):
        sent.append(prompt)
        return json.dumps(answer) if kw.get("schema") else "Comments praise the materials."

    monkeypatch.setattr(main, "call_llm", fake)
    monkeypatch.setattr(settings, "PIPELINE_MODE", "single")
    report = main.analysis_pipeline("T", [
        {"text": "Classroom activities (e.g. discussions, group activities, lectures, presentations): very effective", "question": Q},
    ], write_files=False, use_rag=False, model_choice="openai")
    comment_block = sent[0].split('<student_comment id="')[1]
    assert "discussions, group activities" not in comment_block  # the label is not inside the student's text
    assert "Category: Classroom activities" in sent[0]           # but it is there as context
    scored = {c["topic"] for c in report["categories"] if c.get("scored_comment_count")}
    assert scored == {"Learning resources and materials"}      # the topic quoted from the label was dropped


def test_claude_5_5_requests_send_no_temperature_and_leave_room_for_thinking(monkeypatch):
    sent = {}

    class Reply:
        status_code = 200

        def json(self):
            return {"content": [{"type": "thinking", "thinking": ""}, {"type": "text", "text": '{"ok": 1}'}],
                    "stop_reason": "end_turn", "usage": {"input_tokens": 10, "output_tokens": 5}}

    def post(url, headers=None, json=None, timeout=None):
        sent.clear()
        sent.update(json)
        return Reply()

    monkeypatch.setattr(main.requests, "post", post)
    monkeypatch.setattr(settings, "LLM_CACHE", False)
    monkeypatch.setattr(main, "_api_key", lambda provider: "test")
    for model in ("claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"):
        token = main.model_override.set(model)
        try:
            out = main.call_llm("student text", model_choice="anthropic", system="RULES", schema={"type": "object"})
        finally:
            main.model_override.reset(token)
        assert out == '{"ok": 1}'
        assert sent["model"] == model
        assert "temperature" not in sent and sent["max_tokens"] >= 16000
        assert sent["output_config"]["effort"] == "low" and sent["output_config"]["format"]["type"] == "json_schema"


def test_a_rejected_request_explains_why_and_is_not_retried(monkeypatch):
    calls = []

    class Reply:
        status_code = 400

        def json(self):
            return {"type": "error", "error": {"type": "invalid_request_error", "message": "temperature is not supported for this model"}}

    def post(url, headers=None, json=None, timeout=None):
        calls.append(1)
        return Reply()

    monkeypatch.setattr(main.requests, "post", post)
    monkeypatch.setattr(settings, "LLM_CACHE", False)
    monkeypatch.setattr(main, "_api_key", lambda provider: "test")
    with pytest.raises(main.ProviderRequestError, match="temperature is not supported"):
        main.call_llm("x", model_choice="anthropic", max_retries=3)
    assert len(calls) == 1


def test_a_claude_refusal_is_an_error_not_an_empty_answer(monkeypatch):
    class Reply:
        status_code = 200

        def json(self):
            return {"content": [], "stop_reason": "refusal", "stop_details": {"category": "cyber"}, "usage": {}}

    monkeypatch.setattr(main.requests, "post", lambda *a, **k: Reply())
    monkeypatch.setattr(settings, "LLM_CACHE", False)
    monkeypatch.setattr(main, "_api_key", lambda provider: "test")
    with pytest.raises(RuntimeError, match="declined"):
        main.call_llm("x", model_choice="anthropic", max_retries=0)


def test_a_run_where_most_comments_fail_stops_with_the_reason(monkeypatch):
    def fake(prompt, **kw):
        raise main.ProviderRequestError("Anthropic returned HTTP 400: temperature is not supported for this model")

    monkeypatch.setattr(main, "call_llm", fake)
    monkeypatch.setattr(main, "MODEL_TASK_MAX_RETRIES", 1)
    monkeypatch.setattr(settings, "PIPELINE_MODE", "single")
    with pytest.raises(main.AnalysisFailedError, match="could not analyze 5 of 5 comments.*temperature is not supported"):
        main.analysis_pipeline("T", [f"Lectures were clear {i}." for i in range(5)], write_files=False, use_rag=False,
                               model_choice="anthropic")


def test_the_schema_sent_to_claude_has_no_type_lists_next_to_enums():
    converted = main._anthropic_schema(main.ANALYSIS_SCHEMA)
    direction = converted["properties"]["topics"]["items"]["properties"]["direction"]
    assert direction == {"anyOf": [{"type": "string", "enum": ["too_fast", "too_slow", "appropriate"]}, {"type": "null"}]}
    score = converted["properties"]["topics"]["items"]["properties"]["score"]
    assert score == {"anyOf": [{"type": "integer"}, {"type": "null"}]}
    assert main.ANALYSIS_SCHEMA["properties"]["topics"]["items"]["properties"]["direction"]["type"] == ["string", "null"]  # OpenAI's copy unchanged

    def walk(node):
        if isinstance(node, dict):
            assert not (isinstance(node.get("type"), list) and "enum" in node)
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)
    walk(converted)
