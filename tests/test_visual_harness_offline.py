"""The local harness (`tests/visual/serve.py`) must not reach outside services.

It removes the service keys from the environment, but the backend calls
load_dotenv() on import, which put them back from the repository's .env: the
import screen's column guess then went out to OpenAI (6.12.2026). Run in a
child process, so the harness's patches don't leak into the other tests.
"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

_CHILD = """
import os, sys
sys.argv = ["serve.py", "rich", "0"]
sys.path.insert(0, os.path.join(sys.argv_root, "tests", "visual"))
import serve  # noqa: F401  (sets the harness up; the server only starts as __main__)
from backend import app as app_module, card_import, supabase_config
for module in (supabase_config, app_module):
    module.load_dotenv(sys.env_file)
print(os.environ.get("OPENAI_API_KEY"), os.environ.get("SUPABASE_URL"), card_import._openai())
"""


def test_the_harness_reads_no_env_file(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text("OPENAI_API_KEY=sk-not-real\nSUPABASE_URL=https://not-real.example\n", encoding="utf-8")
    code = f"import sys; sys.argv_root = {str(ROOT)!r}; sys.env_file = {str(env_file)!r}\n" + _CHILD
    env = {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "SUPABASE_URL", "SUPABASE_KEY")}
    out = subprocess.run([sys.executable, "-B", "-c", code], cwd=ROOT, env=env,
                         capture_output=True, text=True, timeout=120)
    assert out.returncode == 0, out.stderr[-2000:]
    assert out.stdout.strip().splitlines()[-1] == "None None None"
