"""Paths and process helpers shared by the checks. Standard library only."""
import json, os, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEAN = ROOT / "lean"
# A fast run writes next to the published results, never over them.
RESULTS = ROOT / "results" / ("fast" if "--fast" in sys.argv else "")
os.environ["PAISAPROOF_RESULTS"] = str(RESULTS)
# Editors and fresh shells do not always have elan on PATH.
os.environ["PATH"] = os.environ.get("PATH", "") + os.pathsep + str(Path.home() / ".elan" / "bin")


def tool(name):
    path = shutil.which(name)
    if not path:
        sys.exit(f"{name} was not found. See the quick start in README.md.")
    return path


def run(args, cwd=ROOT, timeout=900, env=None):
    """Runs a command and returns (exit code, combined output)."""
    p = subprocess.run([tool(args[0]), *map(str, args[1:])], cwd=cwd, timeout=timeout, env={**os.environ, **(env or {})},
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace")
    return p.returncode, p.stdout


def save(name, data):
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / name).write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
