"""Update emails to the site owner (Matan, 5.10): a new family signed up, someone
joined a family.

Sent through Resend. Without `RESEND_API_KEY` and `OWNER_NOTIFY_EMAIL` in the
environment nothing is sent, silently: locally and in tests there is no key,
and that is the desired state.

Sending runs on a separate thread, so signup doesn't wait for Resend, and so
a failure there (bad key, service down) is never visible to the user. The
thread never touches the database: everything the email needs is fetched in
the request itself and passed in as text. The shared Supabase client is not
safe to use from several threads (see `_run_queries` in app.py).
"""
import html
import logging
import os
import threading
from email.utils import parseaddr

import httpx

logger = logging.getLogger(__name__)

_RESEND_URL = "https://api.resend.com/emails"
# The sender, on the site's own domain (verified in Resend). `EMAIL_FROM` in the
# environment replaces it; the address inside it is also where a reply goes.
# A plain "+" here, with no direction mark: this is a mail header, not a line
# of Hebrew.
_DEFAULT_FROM = "SmartFin+ <info@smartfinplus.com>"


def sender() -> tuple:
    """(`from`, `reply_to`) for every mail sent through Resend."""
    frm = os.environ.get("EMAIL_FROM", "").strip() or _DEFAULT_FROM
    return frm, parseaddr(frm)[1] or parseaddr(_DEFAULT_FROM)[1]


def notify_owner(subject: str, lines: list) -> bool:
    """Sends to the site owner. Returns whether it was dispatched (not whether it arrived)."""
    key = os.environ.get("RESEND_API_KEY", "").strip()
    to = os.environ.get("OWNER_NOTIFY_EMAIL", "").strip()
    if not key or not to:
        return False
    # Empty line = gap between sections (family details / who it is)
    body_html = "".join(f"<p style=\"margin:0 0 6px\">{html.escape(line)}</p>" if line
                        else "<div style=\"height:10px\"></div>" for line in lines)
    frm, reply_to = sender()
    payload = {
        "from": frm,
        "reply_to": reply_to,
        "to": [to],
        "subject": subject,
        "text": "\n".join(lines),
        "html": f'<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px">{body_html}</div>',
    }
    threading.Thread(target=_send, args=(key, payload), daemon=False).start()  # not daemon: a worker recycled by --max-requests waits for it
    return True


def _send(key: str, payload: dict) -> None:
    try:
        r = httpx.post(_RESEND_URL, json=payload, timeout=10,
                       headers={"Authorization": f"Bearer {key}"})
        if r.status_code >= 300:
            logger.warning("notify_owner: Resend %s: %s", r.status_code, r.text[:300])
    except Exception:
        logger.exception("notify_owner")
