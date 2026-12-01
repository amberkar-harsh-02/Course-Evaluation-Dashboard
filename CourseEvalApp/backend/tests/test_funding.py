"""Key nicknames and the professor's own choice between lab credit and their own API key."""
import config
import credits
from conftest import auth_header
from models import CreditMode, Role, UsageLog, User

OWN_KEY = "sk-proj-abcdefghijklmnopqrstuvwxyz1234WXYZ"


def me(client, headers):
    return client.get("/api/me/credits", headers=headers).json()


def test_a_key_can_have_a_nickname_that_is_edited_and_cleared(client, make_user):
    make_user("prof@csumb.edu")
    headers = auth_header(client, "prof@csumb.edu")
    saved = client.put("/api/me/api-key", json={"api_key": OWN_KEY, "name": "  Work   OpenAI "}, headers=headers).json()
    assert saved["api_key_name"] == "Work OpenAI"
    assert client.put("/api/me/api-key-name", json={"name": "Lab key"}, headers=headers).json()["api_key_name"] == "Lab key"
    assert client.put("/api/me/api-key-name", json={"name": ""}, headers=headers).json()["api_key_name"] is None
    client.put("/api/me/api-key-name", json={"name": "Lab key"}, headers=headers)
    deleted = client.delete("/api/me/api-key", headers=headers).json()
    assert deleted["api_key_name"] is None and deleted["funding"] == "lab"


def test_a_nickname_needs_a_saved_key_and_has_a_length_limit(client, make_user):
    make_user("prof@csumb.edu")
    headers = auth_header(client, "prof@csumb.edu")
    assert client.put("/api/me/api-key-name", json={"name": "Work"}, headers=headers).status_code == 400
    too_long = client.put("/api/me/api-key", json={"api_key": OWN_KEY, "name": "x" * 61}, headers=headers)
    assert too_long.status_code == 422


def test_a_capped_professor_with_a_key_can_switch_both_ways(client, db_session, make_user):
    user_id = make_user("prof@csumb.edu")
    headers = auth_header(client, "prof@csumb.edu")
    client.put("/api/me/api-key", json={"api_key": OWN_KEY, "name": "Work OpenAI"}, headers=headers)
    status = me(client, headers)
    assert status["funding"] == "lab" and status["can_switch"] is True

    own = client.put("/api/me/funding", json={"use": "own"}, headers=headers).json()
    assert own["funding"] == "own"
    with db_session() as db:
        user = db.get(User, user_id)
        plan = credits.plan_run(db, user, "openai")
        assert plan.uses_own_key and plan.api_key == OWN_KEY
        credits.record_usage(db, user, {"input_tokens": 9000, "output_tokens": 900, "estimated_cost_usd": 3.5}, plan)
        assert credits.lab_spend_this_year(db, user) == 0  # own-key runs never use lab credit

    lab = client.put("/api/me/funding", json={"use": "lab"}, headers=headers).json()
    assert lab["funding"] == "lab"
    with db_session() as db:
        assert not credits.plan_run(db, db.get(User, user_id), "openai").uses_own_key


def test_switching_to_lab_credit_still_respects_the_cap(client, db_session, make_user):
    user_id = make_user("prof@csumb.edu")
    headers = auth_header(client, "prof@csumb.edu")
    client.put("/api/me/api-key", json={"api_key": OWN_KEY}, headers=headers)
    with db_session() as db:
        db.add(UsageLog(user_id=user_id, cost_usd=config.DEFAULT_YEARLY_CAP_USD, used_own_key=False, input_tokens=1, output_tokens=1))
        db.commit()
    client.put("/api/me/funding", json={"use": "lab"}, headers=headers)
    with db_session() as db:
        import pytest
        from fastapi import HTTPException
        with pytest.raises(HTTPException) as refused:
            credits.plan_run(db, db.get(User, user_id), "openai")
        assert refused.value.status_code == 402
    # Their own key still works when the lab cap is used up
    client.put("/api/me/funding", json={"use": "own"}, headers=headers)
    with db_session() as db:
        assert credits.plan_run(db, db.get(User, user_id), "openai").uses_own_key


def test_switching_is_refused_without_a_key_or_in_own_key_only_mode(client, make_user):
    make_user("admin@csumb.edu", role=Role.ADMIN)
    user_id = make_user("prof@csumb.edu")
    headers = auth_header(client, "prof@csumb.edu")
    no_key = client.put("/api/me/funding", json={"use": "own"}, headers=headers)
    assert no_key.status_code == 400 and "Account page" in no_key.json()["detail"]
    client.put("/api/me/api-key", json={"api_key": OWN_KEY}, headers=headers)
    client.patch(f"/api/admin/users/{user_id}/credits", json={"credit_mode": "own_key"}, headers=auth_header(client, "admin@csumb.edu"))
    status = me(client, headers)
    assert status["funding"] == "own" and status["can_switch"] is False
    refused = client.put("/api/me/funding", json={"use": "lab"}, headers=headers)
    assert refused.status_code == 400 and "administrator" in refused.json()["detail"]
    assert client.put("/api/me/funding", json={"use": "free"}, headers=headers).status_code == 422


def test_professors_without_a_custom_limit_follow_the_current_default_cap(client, db_session, make_user, monkeypatch):
    user_id = make_user("prof@csumb.edu")
    headers = auth_header(client, "prof@csumb.edu")
    with db_session() as db:
        assert db.get(User, user_id).yearly_cap_usd is None  # no copy of the default is stored
    monkeypatch.setattr(config, "DEFAULT_YEARLY_CAP_USD", 30.0)
    with db_session() as db:
        db.add(UsageLog(user_id=user_id, cost_usd=4.5, used_own_key=False, input_tokens=1, output_tokens=1))
        db.commit()
    status = me(client, headers)
    assert status["yearly_cap_usd"] == 30 and status["remaining_usd"] == 25.5 and status["cap_is_default"] is True


def test_a_custom_limit_still_wins_and_clearing_it_returns_to_the_default(client, make_user):
    make_user("admin@csumb.edu", role=Role.ADMIN)
    user_id = make_user("prof@csumb.edu")
    admin = auth_header(client, "admin@csumb.edu")
    client.patch(f"/api/admin/users/{user_id}/credits", json={"credit_mode": "our_key_capped", "yearly_cap_usd": 50}, headers=admin)
    headers = auth_header(client, "prof@csumb.edu")
    assert me(client, headers)["yearly_cap_usd"] == 50
    client.patch(f"/api/admin/users/{user_id}/credits", json={"credit_mode": "our_key_capped"}, headers=admin)
    status = me(client, headers)
    assert status["yearly_cap_usd"] == config.DEFAULT_YEARLY_CAP_USD and status["cap_is_default"] is True


def test_unlimited_professors_show_no_cap(client, make_user):
    make_user("admin@csumb.edu", role=Role.ADMIN)
    user_id = make_user("prof@csumb.edu")
    client.patch(f"/api/admin/users/{user_id}/credits", json={"credit_mode": CreditMode.OUR_KEY_UNLIMITED},
                 headers=auth_header(client, "admin@csumb.edu"))
    status = me(client, auth_header(client, "prof@csumb.edu"))
    assert status["yearly_cap_usd"] is None and status["remaining_usd"] is None and status["funding"] == "lab"
