"""The visual harness for the phone app: `serve.py`'s in-memory site, plus a
password check, so the app's routes can be tried over real HTTP.

    python -B tests/visual/app_serve.py [YYYY-MM-DD]     (from the repository root)

Serves on 127.0.0.1:8611. Sign in as `michal@example.com` with the password
`right`. Nothing here touches the network; see `serve.py`. The harness's clock
is pinned to 11.11.2026, so "the current month" on the server is November.
The app takes "today" from the phone, so with a simulator give the phone's
date, and the two agree on what the current month is.

Point the app at it with `EXPO_PUBLIC_API_URL=http://127.0.0.1:8611` (the
simulator), or serve a web export and proxy `/api/` to it
(`mobile/tools/shots.cjs`).
"""
import os
import runpy
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv = ["serve.py", "rich", "8611"] + sys.argv[1:2]
ns = runpy.run_path(os.path.join(HERE, "serve.py"), run_name="harness")
db, demo, app, FAKE = ns["db"], ns["demo"], ns["app"], ns["FAKE"]
me = next(p for p in FAKE.tables["profiles"] if p["id"] == demo.ME)


class _Obj:
    def __init__(self, **fields):
        self.__dict__.update(fields)


def sign_in(email, password):
    if email == me["email"] and password == "right":
        return _Obj(user=_Obj(id=demo.ME, email=email),
                    session=_Obj(access_token="a1", refresh_token="r1", expires_at=time.time() + 3000)), None
    return None, "Invalid login credentials"


db.sign_in = sign_in
db.set_auth_token = lambda _token: None
db.log_login_event = lambda *a, **k: None
db.web_session_open = lambda *a: None
db.web_session_close = lambda *a: None
db.web_session_get = lambda *a: None
db.sign_out_session = lambda *a: False

if __name__ == "__main__":
    print("email:", me["email"], "| password: right", flush=True)
    app.run(host="127.0.0.1", port=8611, use_reloader=False, threaded=False)
