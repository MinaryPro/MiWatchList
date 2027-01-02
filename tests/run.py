"""Entrée unique, utilisable en local et dans GitHub Actions."""
from pathlib import Path
import subprocess, sys
root = Path(__file__).resolve().parents[1]
for script in ("static.py", "recommendations.py", "library.py", "navigation.py", "settings.py", "controls.py", "cloud.py", "upgrade.py"):
    print("\n=== " + script + " ===", flush=True)
    subprocess.run([sys.executable, str(root / "tests" / script)], cwd=root, check=True)
print("\nTous les tests MiWatchList sont passés.", flush=True)
