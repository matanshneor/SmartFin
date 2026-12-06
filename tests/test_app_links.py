"""Links that open the phone app (Apple's universal links, 6.12.2026).

An iPhone with the app installed asks the site which of its addresses belong
to the app. Only the invite link does: every other address stays the site's,
so nothing else leaves the browser by surprise.
"""
import json
import os

import pytest

from backend.app import app

_HERE = os.path.dirname(os.path.abspath(__file__))


def _answer():
    return app.test_client().get("/.well-known/apple-app-site-association")


@pytest.mark.unit
def test_apple_is_told_plainly_and_without_a_session():
    answer = _answer()
    assert answer.status_code == 200          # no redirect to sign-in: Apple follows none
    assert answer.mimetype == "application/json"


@pytest.mark.unit
def test_only_the_invite_link_opens_the_app():
    details = _answer().get_json()["applinks"]["details"]
    assert len(details) == 1
    assert details[0]["components"] == [{"/": "/join/*"}]


@pytest.mark.unit
def test_the_app_named_is_the_one_that_is_built():
    """The id is Apple's team and the bundle; the bundle is `mobile/app.json`'s,
    and the app names this site back."""
    with open(os.path.join(_HERE, "..", "mobile", "app.json"), encoding="utf-8") as f:
        ios = json.load(f)["expo"]["ios"]
    (app_id,) = _answer().get_json()["applinks"]["details"][0]["appIDs"]
    team, _, bundle = app_id.partition(".")
    assert team == "7BGAUGJ263"
    assert bundle == ios["bundleIdentifier"]
    assert ios["associatedDomains"] == ["applinks:smartfinplus.com"]
